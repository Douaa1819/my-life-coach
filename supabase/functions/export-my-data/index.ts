// A copy of the caller's own data as one JSON document.
//
//   POST /functions/v1/export-my-data
//   -> 200 { schemaVersion, exportedAt, about, account, data: { ... }, notIncluded: [...] }
//   -> 401 unauthenticated | 429 rate_limited | 413 too_large | 503 unavailable
//
// Everything is read AS THE CALLER (row level security), so it can only ever contain their own
// rows. The service role is used for one thing only: the "one export per 10 minutes" counter.
// Nothing from the export is logged. The response is marked no-store.
// See docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  EXPORT_MAX_ROWS_PER_TABLE,
  EXPORT_PAGE_SIZE,
  EXPORT_TABLES,
  buildExport,
  type ExportKey,
} from '../_shared/account-core.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('Authorization');
  if (!url || !anonKey || !serviceKey) return json(503, { error: 'unavailable' });
  if (!authorization) return json(401, { error: 'unauthenticated' });

  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await asUser.auth.getUser();
  if (userError || !userData.user) return json(401, { error: 'unauthenticated' });
  const user = userData.user;

  const asService = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: allowed, error: limitError } = await asService.rpc('export_try_consume', {
    p_user: user.id,
  });
  if (limitError) return json(503, { error: 'unavailable' });
  if (allowed !== true) return json(429, { error: 'rate_limited' });

  const tables: Partial<Record<ExportKey, Record<string, unknown>[]>> = {};
  for (const { key, table, order } of EXPORT_TABLES) {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += EXPORT_PAGE_SIZE) {
      const { data, error } = await asUser
        .from(table)
        .select('*')
        .order(order, { ascending: true })
        .range(from, from + EXPORT_PAGE_SIZE - 1);
      if (error) {
        console.error('export-my-data: read failed for', table, error.code ?? 'unknown');
        return json(503, { error: 'unavailable' });
      }
      rows.push(...((data ?? []) as Record<string, unknown>[]));
      if (!data || data.length < EXPORT_PAGE_SIZE) break;
      if (rows.length >= EXPORT_MAX_ROWS_PER_TABLE) return json(413, { error: 'too_large' });
    }
    tables[key] = rows;
  }

  const document = buildExport({
    account: {
      id: user.id,
      email: user.email ?? null,
      createdAt: user.created_at ?? null,
      lastSignInAt: user.last_sign_in_at ?? null,
    },
    tables,
    now: new Date(),
  });
  return json(200, document);
});
