// Permanent account deletion. The only place the service role is used for this.
//
//   POST /functions/v1/delete-account   { "confirm_email": string }
//   -> 200 { deleted: true }
//   -> 400 invalid_input | 401 unauthenticated | 403 email_mismatch / reauth_required
//   -> 503 unavailable
//
// Steps: verify the caller's JWT -> check the typed email and a recent password sign-in ->
// sign every session out -> delete the auth user. Every personal table references auth.users
// with ON DELETE CASCADE, so the rows go with it (supabase/tests/database/account_deletion.test.sql).
// Nothing personal is logged. See docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { decideDeletion } from '../_shared/account-core.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_input' });
  }

  const decision = decideDeletion({
    body,
    accountEmail: user.email,
    lastSignInAt: user.last_sign_in_at,
    now: Date.now(),
  });
  if (!decision.ok) return json(decision.status, { error: decision.code });

  const asService = createClient(url, serviceKey, { auth: { persistSession: false } });

  // End every session first, so no other device can keep using this account while it goes.
  const token = authorization.replace(/^Bearer\s+/i, '');
  const { error: signOutError } = await asService.auth.admin.signOut(token, 'global');
  if (signOutError) console.error('delete-account: could not revoke sessions');

  const { error: deleteError } = await asService.auth.admin.deleteUser(user.id);
  if (deleteError) {
    // The code only; never the account, the email or the message text.
    console.error('delete-account: delete failed', deleteError.status ?? 'unknown');
    return json(503, { error: 'unavailable' });
  }

  console.log('delete-account: completed');
  return json(200, { deleted: true });
});
