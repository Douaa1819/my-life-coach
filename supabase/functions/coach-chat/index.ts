// AI Coach. The only place the Gemini key is ever read: from the function's own secrets,
// never from the app. See docs/BACKEND_PLAN.md, section 7, and supabase/functions/README.md.
//
//   POST /functions/v1/coach-chat   { "message": string, "conversation_id"?: uuid }
//   -> 200 { conversation_id, reply, suggestions: [{ id, title, duration_minutes, effort }], safety? }
//   -> 400 invalid_input | 401 unauthenticated | 429 rate_limited / quota_exceeded | 502/503 unavailable
//
// Steps: verify the caller -> validate the body -> crisis check (a fixed reply, no model call)
// -> usage limit -> read only what the person shared, as the person (row level security) ->
// ask Gemini -> validate its answer -> store messages and suggestions with the service role.
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  CRISIS_REPLY,
  HISTORY_LIMIT,
  MAX_CONTEXT_ITEMS,
  UNAVAILABLE_REPLY,
  buildGeminiBody,
  buildSystemPrompt,
  detectCrisis,
  extractGeminiText,
  parseChatRequest,
  parseCoachAnswer,
  summariseCheckins,
  type CoachContext,
  type HistoryItem,
  type Tone,
} from '../_shared/coach-core.ts';

const DAILY_LIMIT = 40;
const PER_MINUTE_LIMIT = 6;
const MODEL_TIMEOUT_MS = 20_000;
const DEFAULT_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Errors carry a stable code only. Details go to the function log, never to the person. */
function fail(status: number, code: string) {
  return json(status, { error: code });
}

async function askGemini(system: string, history: HistoryItem[], message: string) {
  const key = Deno.env.get('GEMINI_API_KEY');
  const model = Deno.env.get('GEMINI_MODEL');
  if (!key || !model) return { ok: false as const, reason: 'not_configured' };
  const base = Deno.env.get('GEMINI_API_BASE') ?? DEFAULT_API_BASE;
  try {
    const response = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(buildGeminiBody(system, history, message)),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    if (!response.ok) return { ok: false as const, reason: `model_status_${response.status}` };
    const text = extractGeminiText(await response.json());
    return text ? { ok: true as const, text } : { ok: false as const, reason: 'empty_answer' };
  } catch (error) {
    return { ok: false as const, reason: error instanceof Error ? error.name : 'model_error' };
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return fail(405, 'method_not_allowed');

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('Authorization');
  if (!url || !anonKey || !serviceKey) return fail(503, 'unavailable');
  if (!authorization) return fail(401, 'unauthenticated');

  // The caller, acting as themselves: row level security limits everything they read.
  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await asUser.auth.getUser();
  if (userError || !userData.user) return fail(401, 'unauthenticated');
  const userId = userData.user.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'invalid_input');
  }
  const chat = parseChatRequest(body);
  if (!chat) return fail(400, 'invalid_input');

  const asService = createClient(url, serviceKey, { auth: { persistSession: false } });

  // A person in crisis gets a fixed, kind reply: no model call, and no usage limit in the way.
  const crisis = detectCrisis(chat.message);

  if (!crisis) {
    const { data: allowed, error: limitError } = await asService.rpc('coach_try_consume', {
      p_user: userId,
      p_daily_limit: DAILY_LIMIT,
      p_per_minute: PER_MINUTE_LIMIT,
    });
    if (limitError) return fail(503, 'unavailable');
    if (allowed === 'daily_limit') return fail(429, 'quota_exceeded');
    if (allowed === 'too_fast') return fail(429, 'rate_limited');
  }

  // The conversation: an existing one of theirs, or a new one.
  let conversationId = chat.conversationId;
  if (conversationId) {
    const { data } = await asUser
      .from('coach_conversations')
      .select('id')
      .eq('id', conversationId)
      .maybeSingle();
    if (!data) return fail(404, 'conversation_not_found');
  }

  let reply: string;
  let steps: { title: string; minutes: number; effort: 1 | 2 | 3; goalIndex: number | null }[] = [];
  let goalIds: string[] = [];

  if (crisis) {
    reply = CRISIS_REPLY;
  } else {
    const { data: settings } = await asUser
      .from('coach_settings')
      .select('share_goals, share_habits, share_checkins, tone')
      .maybeSingle();
    const tone = (settings?.tone ?? 'gentle') as Tone;
    const context: CoachContext = {};

    if (settings?.share_goals) {
      const { data: goals } = await asUser
        .from('goals')
        .select('id, title, category, horizon')
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(MAX_CONTEXT_ITEMS);
      goalIds = (goals ?? []).map((goal) => goal.id as string);
      context.goals = (goals ?? []).map((goal, index) => ({
        index: index + 1,
        title: goal.title as string,
        category: goal.category as string,
        horizon: goal.horizon as string,
      }));
      const today = new Date().toISOString().slice(0, 10);
      const { data: tasks } = await asUser
        .from('tasks')
        .select('title, status')
        .eq('task_date', today)
        .limit(MAX_CONTEXT_ITEMS);
      context.todaySteps = (tasks ?? []).map((task) => ({
        title: task.title as string,
        status: task.status as string,
      }));
    }
    if (settings?.share_habits) {
      const { data: habits } = await asUser
        .from('habits')
        .select('title')
        .eq('is_active', true)
        .limit(MAX_CONTEXT_ITEMS);
      context.habits = (habits ?? []).map((habit) => ({ title: habit.title as string }));
    }
    if (settings?.share_checkins) {
      // Numbers only, over the last week. Notes are never read.
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      const { data: rows } = await asUser
        .from('daily_checkins')
        .select('mood, energy, stress, sleep_quality')
        .gte('local_date', since);
      if (rows?.length) context.checkins = summariseCheckins(rows);
    }

    let history: HistoryItem[] = [];
    if (conversationId) {
      const { data: recent } = await asUser
        .from('coach_messages')
        .select('role, content')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(HISTORY_LIMIT);
      history = (recent ?? []).reverse() as HistoryItem[];
    }

    const result = await askGemini(buildSystemPrompt(tone, context), history, chat.message);
    if (!result.ok) {
      console.error('coach-chat: model unavailable:', result.reason);
      return json(result.reason === 'not_configured' ? 503 : 502, {
        error: 'unavailable',
        reply: UNAVAILABLE_REPLY,
      });
    }
    const answer = parseCoachAnswer(result.text, goalIds.length);
    if (answer.reply === '') return json(502, { error: 'unavailable', reply: UNAVAILABLE_REPLY });
    reply = answer.reply;
    steps = answer.steps;
  }

  if (!conversationId) {
    const title = Array.from(chat.message).slice(0, 60).join('').trim();
    const { data, error } = await asService
      .from('coach_conversations')
      .insert({ user_id: userId, title: title || null })
      .select('id')
      .single();
    if (error || !data) return fail(503, 'unavailable');
    conversationId = data.id as string;
  }

  const { error: messageError } = await asService.from('coach_messages').insert([
    { conversation_id: conversationId, user_id: userId, role: 'user', content: chat.message },
    {
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: reply,
      safety_flag: crisis ? 'crisis_redirect' : null,
    },
  ]);
  if (messageError) return fail(503, 'unavailable');
  await asService
    .from('coach_conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  // Suggestions are only proposals. They join the plan if the person accepts them.
  let suggestions: Record<string, unknown>[] = [];
  if (steps.length > 0) {
    const { data } = await asService
      .from('coach_suggestions')
      .insert(
        steps.map((step) => ({
          user_id: userId,
          conversation_id: conversationId,
          goal_id: step.goalIndex ? (goalIds[step.goalIndex - 1] ?? null) : null,
          title: step.title,
          duration_minutes: step.minutes,
          effort: step.effort,
        })),
      )
      .select('id, title, duration_minutes, effort');
    suggestions = data ?? [];
  }

  return json(200, {
    conversation_id: conversationId,
    reply,
    suggestions,
    ...(crisis ? { safety: 'crisis_redirect' } : {}),
  });
});
