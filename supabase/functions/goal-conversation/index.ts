// Guided goal conversation (G2). The only place this feature reads the Gemini key: from the function's
// own secrets, never from the app. Pure rules live in ../_shared/discovery-core.ts (unit tested).
// See docs/GUIDED_GOAL_CONVERSATION_PLAN.md. LOCAL ONLY until the owner approves a hosted rollout gate.
//
//   POST /functions/v1/goal-conversation
//     { "action": "turn", "message"?: string, "skip"?: boolean, "test_notice_ack"?: boolean }
//     { "action": "propose", "test_notice_ack"?: boolean }
//
// Fail closed: nothing reaches Gemini unless GEMINI_TIER is exactly `free_dev` or `paid_approved`.
//   free_dev      Google's Free Tier (may be used and read by people): ONLY allow-listed test accounts
//                 (DISCOVERY_TEST_USER_IDS) and only with test_notice_ack = true.
//   paid_approved Not set anywhere until the owner approves a paid tier; needs the person's consent.
// The client can never choose the tier.
//
// Steps: verify the caller -> validate the body -> access check -> crisis check (fixed reply, no model
// call, nothing stored) -> usage limit -> the person's draft -> ask Gemini -> validate its answer ->
// store the draft with the service role. The function never creates a goal, plan item or task: only
// the person's confirmation (create_goal_from_draft) does.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { CRISIS_REPLY, detectCrisis, extractGeminiText } from '../_shared/coach-core.ts';
import {
  DAILY_LIMIT,
  MAX_PROPOSALS,
  MAX_STORED_MESSAGES,
  MAX_TURNS,
  MESSAGES,
  MODEL_TIMEOUT_MS,
  PER_MINUTE_LIMIT,
  buildFallbackProposal,
  buildProposalBody,
  buildProposalSystemPrompt,
  buildTurnBody,
  buildTurnSystemPrompt,
  chooseFocus,
  classifyModelFailure,
  declinesQuestion,
  decideAccess,
  integrateTurn,
  mergeSlots,
  nextPhase,
  parseAllowList,
  parseDiscoveryRequest,
  parseProposal,
  parseTurnOutput,
  readyForProposal,
  resolveTier,
  slotsValid,
  type Phase,
  type Slots,
} from '../_shared/discovery-core.ts';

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

/** Errors carry a stable code and, where useful, a fixed kind message. Never a raw error. */
function fail(status: number, code: string, reply?: string) {
  return json(status, { error: code, ...(reply ? { reply } : {}) });
}

type Message = { role: 'user' | 'assistant'; content: string };
type ModelResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'not_configured' | 'quota_exceeded' | 'unavailable' };

async function askGemini(body: unknown): Promise<ModelResult> {
  const key = Deno.env.get('GEMINI_API_KEY');
  const model = Deno.env.get('GEMINI_MODEL');
  if (!key || !model) return { ok: false, reason: 'not_configured' };
  const base = Deno.env.get('GEMINI_API_BASE') ?? DEFAULT_API_BASE;
  try {
    const response = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    if (!response.ok) {
      const failure = classifyModelFailure(response.status, await response.text().catch(() => ''));
      return { ok: false, reason: failure };
    }
    const text = extractGeminiText(await response.json());
    return text ? { ok: true, text } : { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

function asMessages(value: unknown): Message[] {
  return Array.isArray(value) ? (value as Message[]) : [];
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return fail(405, 'method_not_allowed');

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization = request.headers.get('Authorization');
  if (!url || !anonKey || !serviceKey) return fail(503, 'unavailable', MESSAGES.unavailable);
  if (!authorization) return fail(401, 'unauthenticated');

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
  const parsed = parseDiscoveryRequest(body);
  if (!parsed) return fail(400, 'invalid_input');

  const asService = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Who may reach the model. The tier comes from this function's environment, never from the request.
  const tier = resolveTier(Deno.env.get('GEMINI_TIER'));
  let consentGiven = false;
  if (tier === 'paid_approved') {
    const { data: settings } = await asService
      .from('coach_settings')
      .select('discovery_ai_consent_at')
      .eq('user_id', userId)
      .maybeSingle();
    consentGiven = !!settings?.discovery_ai_consent_at;
  }
  const access = decideAccess({
    tier,
    allowList: parseAllowList(Deno.env.get('DISCOVERY_TEST_USER_IDS')),
    userId,
    testNoticeAck: parsed.testNoticeAck,
    consentGiven,
  });
  if (!access.ok) {
    return fail(
      access.status,
      access.code,
      access.code === 'unavailable' ? MESSAGES.unavailable : undefined,
    );
  }

  // A person who may be in danger gets a fixed, kind reply: no model call, no usage counted, and
  // nothing from that message is stored.
  if (parsed.action === 'turn' && parsed.message && detectCrisis(parsed.message)) {
    return json(200, { reply: CRISIS_REPLY, safety: 'crisis_redirect', quick_replies: [] });
  }

  const { data: draftRow, error: draftError } = await asService.rpc('goal_draft_start', {
    p_user: userId,
    p_mode: 'ai',
  });
  const draft = draftRow as {
    id: string;
    turns: number;
    proposals_made: number;
    slots: Slots;
    messages: Message[];
  } | null;
  if (draftError || !draft) return fail(503, 'unavailable', MESSAGES.unavailable);

  const consume = async () => {
    const { data, error } = await asService.rpc('discovery_try_consume', {
      p_user: userId,
      p_daily_limit: DAILY_LIMIT,
      p_per_minute: PER_MINUTE_LIMIT,
    });
    if (error) return fail(503, 'unavailable', MESSAGES.unavailable);
    if (data === 'daily_limit') return fail(429, 'daily_limit', MESSAGES.dailyLimit);
    if (data === 'too_fast') return fail(429, 'rate_limited', MESSAGES.tooFast);
    return null;
  };

  const save = (changes: Record<string, unknown>) =>
    asService.from('goal_drafts').update(changes).eq('id', draft.id).eq('user_id', userId);

  const slots: Slots = slotsValid(draft.slots) ? draft.slots : {};
  const history = asMessages(draft.messages);

  // ---- propose ------------------------------------------------------------------------------------
  if (parsed.action === 'propose') {
    if (!readyForProposal(slots)) return fail(409, 'not_ready');
    if (draft.proposals_made >= MAX_PROPOSALS) return fail(409, 'proposal_limit');
    const limited = await consume();
    if (limited) return limited;

    const result = await askGemini(buildProposalBody(buildProposalSystemPrompt(slots), history));
    let proposal = result.ok ? parseProposal(result.text, slots) : null;
    if (!result.ok) console.error('goal-conversation: proposal model unavailable:', result.reason);
    const modelMade = proposal !== null;
    if (!proposal) proposal = buildFallbackProposal(slots);
    if (!proposal) return fail(409, 'not_ready');

    const { error } = await save({
      proposal,
      current_phase: 'review',
      proposals_made: modelMade ? draft.proposals_made + 1 : draft.proposals_made,
    });
    if (error) return fail(503, 'unavailable', MESSAGES.unavailable);
    return json(200, {
      proposal,
      fallback: proposal.fallback,
      ...(result.ok
        ? {}
        : { notice: result.reason === 'quota_exceeded' ? MESSAGES.quota : MESSAGES.unavailable }),
    });
  }

  // ---- turn -----------------------------------------------------------------------------------------
  if (draft.turns >= MAX_TURNS) return fail(409, 'turn_limit', MESSAGES.turnLimit);
  const limited = await consume();
  if (limited) return limited;

  const focus = chooseFocus(slots);
  const userMessage =
    parsed.skip && !parsed.message ? 'Skip this question' : (parsed.message as string);

  // Declining a question ("I'd rather not say", skip) is recognised by code, never by the model.
  const declinedNow =
    focus && focus !== 'wish' && (parsed.skip || declinesQuestion(userMessage)) ? [focus] : [];
  const slotsAfterDecline = mergeSlots(slots, {}, declinedNow);

  const userTexts = [
    ...history.filter((m) => m.role === 'user').map((m) => m.content),
    userMessage,
  ];
  const turnNumber = draft.turns + 1;
  const phase: Phase = nextPhase({
    turns: turnNumber,
    slots: slotsAfterDecline,
    proposalMade: false,
    showNow: false,
  });
  const promptFocus = chooseFocus(slotsAfterDecline);

  const messagesWithUser: Message[] = [...history, { role: 'user', content: userMessage }].slice(
    -MAX_STORED_MESSAGES,
  );
  const system = buildTurnSystemPrompt({
    phase,
    focus: promptFocus,
    answering: focus,
    slots: slotsAfterDecline,
    shrinkFirstStep: false,
  });

  let result = await askGemini(buildTurnBody(system, messagesWithUser));
  let output = result.ok ? parseTurnOutput(result.text, userTexts) : null;
  // One retry for an unusable answer (never for a quota failure).
  if (result.ok && !output) {
    result = await askGemini(buildTurnBody(system, messagesWithUser));
    output = result.ok ? parseTurnOutput(result.text, userTexts) : null;
  }

  if (!output) {
    // Keep what the person said, so the simple questions can carry on from here.
    await save({ messages: messagesWithUser, slots: slotsAfterDecline });
    const reason = result.ok ? 'unavailable' : result.reason;
    console.error('goal-conversation: turn model unavailable:', reason);
    const quota = reason === 'quota_exceeded';
    return json(quota ? 429 : 502, {
      error: quota ? 'quota_exceeded' : 'unavailable',
      reply: quota ? MESSAGES.quota : MESSAGES.unavailable,
      fallback: 'manual',
    });
  }

  const merged = integrateTurn(slotsAfterDecline, output.updates, declinedNow);
  const nextSlots = slotsValid(merged) ? merged : slotsAfterDecline;
  const newPhase = nextPhase({
    turns: turnNumber,
    slots: nextSlots,
    proposalMade: false,
    showNow: false,
  });
  const stored: Message[] = [
    ...messagesWithUser,
    { role: 'assistant', content: output.reply },
  ].slice(-MAX_STORED_MESSAGES);

  const { error: saveError } = await save({
    slots: nextSlots,
    messages: stored,
    turns: turnNumber,
    current_phase: newPhase,
  });
  if (saveError) return fail(503, 'unavailable', MESSAGES.unavailable);

  return json(200, {
    reply: output.reply,
    quick_replies: output.quickReplies,
    phase: newPhase,
    ready: readyForProposal(nextSlots) && newPhase === 'propose',
    turns: turnNumber,
    turns_left: MAX_TURNS - turnNumber,
    slots: nextSlots,
  });
});
