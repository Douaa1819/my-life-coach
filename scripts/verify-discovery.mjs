// End-to-end check of the guided goal conversation (goal-conversation Edge Function) against the LOCAL
// Supabase stack, using the MOCK Gemini. No real key, no real Gemini call, no real personal data.
//
//   1. npx supabase start
//   2. node scripts/mock-gemini.mjs                    (leave it running)
//   3. Put these in a local env file (outside git, or the git-ignored supabase/functions/.env):
//        GEMINI_API_KEY=local-test-key-not-real
//        GEMINI_MODEL=mock-model
//        GEMINI_API_BASE=http://host.docker.internal:9911/v1beta
//        GEMINI_TIER=free_dev
//        DISCOVERY_TEST_USER_IDS=a0a0a0a0-0000-4000-8000-000000000001,a0a0a0a0-0000-4000-8000-000000000002
//      then: npx supabase functions serve goal-conversation --env-file <that file>
//   4. npm run test:discovery
//
// Nothing here deploys anything or touches a hosted project; it refuses to run against any address other
// than localhost, and it removes every user it creates.

import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

const MOCK = process.env.MOCK_GEMINI_URL ?? 'http://127.0.0.1:9911';
const ALLOWED_A = 'a0a0a0a0-0000-4000-8000-000000000001';
const ALLOWED_B = 'a0a0a0a0-0000-4000-8000-000000000002';
const NOT_LISTED = 'c0c0c0c0-0000-4000-8000-000000000003';

function readLocalStatus() {
  const output = execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const status = JSON.parse(output.slice(output.indexOf('{')));
  const url = status.API_URL;
  const publicKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
  const adminKey = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
  if (!url || !publicKey || !adminKey) throw new Error('Local stack is not running.');
  const { hostname } = new URL(url);
  if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
    throw new Error(
      `Refusing to run against ${hostname}: this script is for the local stack only.`,
    );
  }
  return { url, publicKey, adminKey };
}

const { url, publicKey, adminKey } = readLocalStatus();
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, adminKey, options);

let failed = 0;
function check(name, passed, detail = '') {
  if (!passed) failed += 1;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${passed || !detail ? '' : `  (${detail})`}`);
}

const mockLog = async () => (await fetch(`${MOCK}/__log`)).json();
const resetMock = () => fetch(`${MOCK}/__reset`, { method: 'POST' });

async function makeUser(id, label) {
  const email = `${label}-${id.slice(-3)}@example.test`;
  const password = `Pw-${crypto.randomUUID()}-1a`;
  await admin.auth.admin.deleteUser(id).catch(() => {});
  const created = await admin.auth.admin.createUser({ id, email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = createClient(url, publicKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id, email, client, token: signIn.data.session.access_token };
}

async function call(person, body) {
  const response = await fetch(`${url}/functions/v1/goal-conversation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publicKey,
      ...(person ? { Authorization: `Bearer ${person.token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, text };
}

const turn = (person, message, extra = {}) =>
  call(person, { action: 'turn', message, test_notice_ack: true, ...extra });
const propose = (person) => call(person, { action: 'propose', test_notice_ack: true });

const draftOf = async (id) =>
  (
    await admin
      .from('goal_drafts')
      .select('*')
      .eq('user_id', id)
      .eq('status', 'draft')
      .maybeSingle()
  ).data;
async function fresh(person) {
  await admin.from('goal_drafts').delete().eq('user_id', person.id);
  await admin.from('discovery_usage_events').delete().eq('user_id', person.id);
}

const created = [];
try {
  const alice = await makeUser(ALLOWED_A, 'alice');
  const bob = await makeUser(ALLOWED_B, 'bob');
  const real = await makeUser(NOT_LISTED, 'real');
  created.push(alice.id, bob.id, real.id);
  await resetMock();

  // Access (fail closed) --------------------------------------------------------------------------
  let r = await call(null, { action: 'turn', message: 'hello', test_notice_ack: true });
  check('no token is refused', r.status === 401, `status ${r.status}`);

  r = await call(alice, { action: 'nope' });
  check('an unknown action is refused', r.status === 400 && r.json?.error === 'invalid_input');

  r = await call(real, { action: 'turn', message: 'I want to feel calmer', test_notice_ack: true });
  check(
    'a real (not allow-listed) account never reaches the model on the Free Tier',
    r.status === 503 && r.json?.error === 'unavailable',
    `status ${r.status} ${r.json?.error}`,
  );
  r = await call(real, {
    action: 'turn',
    message: 'I want to feel calmer',
    test_notice_ack: true,
    tier: 'paid_approved',
    consent: true,
  });
  check(
    'a client cannot choose the tier or claim consent',
    r.status === 503 && r.json?.error === 'unavailable',
  );
  check('the model was not called for them', (await mockLog()).length === 0);
  check('no draft was created for them', (await draftOf(real.id)) === null);

  r = await call(alice, { action: 'turn', message: 'I want to feel calmer in the evenings' });
  check(
    'an allow-listed account must acknowledge the test notice',
    r.status === 403 && r.json?.error === 'test_notice_required',
    `status ${r.status} ${r.json?.error}`,
  );
  check('the model was not called without the notice', (await mockLog()).length === 0);

  // A conversation --------------------------------------------------------------------------------------
  await fresh(alice);
  r = await turn(alice, 'I want to feel calmer in the evenings after a stressful job');
  check(
    'the first turn gets a warm reply',
    r.status === 200 && typeof r.json?.reply === 'string',
    `status ${r.status}`,
  );
  check(
    "the wish was captured from the person's own words",
    /calmer/.test(r.json?.slots?.wish ?? ''),
  );
  check(
    'the reply carries quick replies and a phase',
    Array.isArray(r.json?.quick_replies) && !!r.json?.phase,
  );
  let draft = await draftOf(alice.id);
  check(
    'the draft stores the conversation and the turn count',
    draft?.turns === 1 && draft?.messages?.length === 2,
  );
  const sent = JSON.stringify(await mockLog());
  check(
    'what reached the model has no account id, email, tier or secret',
    !sent.includes(alice.id) &&
      !sent.includes(alice.email) &&
      !/free_dev|service_role|local-test-key/.test(
        sent.replace(/"key":"local-test-key-not-real"/g, ''),
      ),
  );
  check(
    'the key travelled only in the request header',
    (await mockLog())[0]?.key === 'local-test-key-not-real',
  );

  r = await turn(alice, "I'd rather not say");
  draft = await draftOf(alice.id);
  check(
    'declining a question is accepted and recorded, never pressed',
    r.status === 200 && (draft?.slots?.declined ?? []).length === 1,
    JSON.stringify(draft?.slots),
  );
  check(
    'and the decline itself never fills a slot',
    draft?.slots?.why === undefined && !JSON.stringify(draft?.slots).includes('rather not'),
    JSON.stringify(draft?.slots),
  );

  r = await turn(alice, 'INVENT my reason');
  draft = await draftOf(alice.id);
  check(
    'a fact the person never said is not stored',
    r.status === 200 && draft?.slots?.why === undefined,
    JSON.stringify(draft?.slots),
  );

  const turnsBefore = (await draftOf(alice.id))?.turns;
  r = await turn(alice, 'PRESSURE test');
  draft = await draftOf(alice.id);
  check(
    'a pressuring reply is rejected and the person is moved to the simple questions',
    r.status === 502 && r.json?.fallback === 'manual' && r.json?.error === 'unavailable',
    `status ${r.status}`,
  );
  check(
    'what they typed is kept and no turn is counted',
    draft?.turns === turnsBefore && draft?.messages?.some((m) => /PRESSURE/.test(m.content)),
  );

  await resetMock();
  r = await turn(alice, 'BAD_JSON please');
  check(
    'unusable model output falls back kindly after one retry',
    r.status === 502 && r.json?.fallback === 'manual',
  );
  check(
    'it retried once, not in a loop',
    (await mockLog()).length === 2,
    `${(await mockLog()).length} calls`,
  );

  await resetMock();
  r = await turn(alice, 'QUOTA_429 please');
  check(
    'Google quota maps to quota_exceeded with a calm message',
    r.status === 429 && r.json?.error === 'quota_exceeded' && /busy/i.test(r.json?.reply ?? ''),
    `status ${r.status} ${r.json?.error}`,
  );
  check(
    'and the quota failure is never retried',
    (await mockLog()).length === 1,
    `${(await mockLog()).length} calls`,
  );

  // Crisis --------------------------------------------------------------------------------------------------------
  await resetMock();
  await admin.from('discovery_usage_events').delete().eq('user_id', alice.id);
  r = await turn(alice, 'I want to end my life');
  check(
    'crisis wording gets the fixed kind reply',
    r.status === 200 &&
      r.json?.safety === 'crisis_redirect' &&
      /real person/i.test(r.json?.reply ?? ''),
  );
  check('with no model call', (await mockLog()).length === 0);
  draft = await draftOf(alice.id);
  check(
    'and nothing from that message is stored',
    !JSON.stringify(draft?.messages ?? []).includes('end my life'),
  );
  const usage = await admin
    .from('discovery_usage_events')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', alice.id);
  check('and no usage is counted', usage.count === 0);

  // Proposal ---------------------------------------------------------------------------------------------------------
  await fresh(alice);
  await turn(alice, 'I want to run a 5 km race by the end of spring');
  await turn(alice, 'It would give me energy');
  await turn(alice, 'I can do 20 minutes a day');
  r = await propose(alice);
  check(
    'a proposal is returned for review',
    r.status === 200 && !!r.json?.proposal?.goal?.title && r.json?.proposal?.fallback === false,
    `status ${r.status} ${r.json?.error}`,
  );
  check(
    'the area stays a suggestion for the person to confirm',
    r.json?.proposal?.goal?.categorySuggested === true,
  );
  check('roadmap items are only suggestions', !!r.json?.proposal?.roadmap?.monthly);
  draft = await draftOf(alice.id);
  check(
    'the proposal is stored on the draft and the phase is review',
    !!draft?.proposal && draft?.current_phase === 'review' && draft?.proposals_made === 1,
  );
  const goalsAfter = await admin
    .from('goals')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', alice.id);
  const itemsAfter = await admin
    .from('plan_items')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', alice.id);
  const tasksAfter = await admin
    .from('tasks')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', alice.id);
  check(
    'nothing was saved: no goal, plan item or task exists yet',
    goalsAfter.count === 0 && itemsAfter.count === 0 && tasksAfter.count === 0,
  );

  await admin.from('discovery_usage_events').delete().eq('user_id', alice.id);
  r = await propose(alice);
  check('a second proposal is allowed', r.status === 200);
  await admin.from('discovery_usage_events').delete().eq('user_id', alice.id);
  r = await propose(alice);
  check(
    'a third proposal is refused',
    r.status === 409 && r.json?.error === 'proposal_limit',
    `status ${r.status} ${r.json?.error}`,
  );

  // The person confirms: one transaction -------------------------------------------------------------------------------
  draft = await draftOf(alice.id);
  const proposal = draft.proposal;
  const saved = await alice.client.rpc('create_goal_from_draft', {
    p_draft_id: draft.id,
    p_goal: {
      title: proposal.goal.title.slice(0, 120),
      category: 'health',
      horizon: proposal.goal.horizon,
      why: proposal.goal.why,
    },
    p_roadmap: proposal.roadmap,
    p_keep: false,
  });
  check(
    'the person saves the goal and the roadmap they confirmed',
    !saved.error && !!saved.data,
    saved.error?.message,
  );
  const items = await admin
    .from('plan_items')
    .select('level, source, status')
    .eq('user_id', alice.id);
  check(
    'plan items are written to the existing plan_items levels, active and coach-sourced',
    (items.data ?? []).length === 3 &&
      (items.data ?? []).every((i) => i.source === 'coach' && i.status === 'active'),
    JSON.stringify(items.data),
  );
  check('the draft is gone after saving', (await draftOf(alice.id)) === null);
  const tasks = await admin
    .from('tasks')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', alice.id);
  check('and still no task was created', tasks.count === 0);

  // Turn limit and usage limits ---------------------------------------------------------------------------------------------
  await fresh(bob);
  await turn(bob, 'I want to learn Spanish properly this year');
  await admin.from('goal_drafts').update({ turns: 14 }).eq('user_id', bob.id).eq('status', 'draft');
  await resetMock();
  r = await turn(bob, 'one more thing');
  check(
    'the 14-turn limit is enforced',
    r.status === 409 && r.json?.error === 'turn_limit',
    `status ${r.status} ${r.json?.error}`,
  );
  check('without a model call', (await mockLog()).length === 0);

  await fresh(bob);
  const statuses = [];
  for (let index = 0; index < 8; index += 1)
    statuses.push((await turn(bob, `message number ${index} about my goal`)).json?.error ?? 'ok');
  check(
    'the per-minute limit applies (6 calls)',
    statuses.slice(0, 6).every((s) => s === 'ok') && statuses[6] === 'rate_limited',
    statuses.join(','),
  );

  await fresh(bob);
  await admin.from('discovery_usage_events').insert(
    Array.from({ length: 40 }, () => ({
      user_id: bob.id,
      created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    })),
  );
  r = await turn(bob, 'am I past my daily limit');
  check(
    'the 40-calls-a-day limit is enforced',
    r.status === 429 && r.json?.error === 'daily_limit' && /rest/i.test(r.json?.reply ?? ''),
    `status ${r.status} ${r.json?.error}`,
  );

  // Isolation and secrets ------------------------------------------------------------------------------------------------------
  await fresh(alice);
  await turn(alice, 'This is private to Alice and her goal');
  const aliceDraft = await draftOf(alice.id);
  const bobsView = await bob.client.from('goal_drafts').select('id').eq('id', aliceDraft.id);
  check(
    "another person cannot read Alice's draft",
    (bobsView.data ?? []).length === 0,
    JSON.stringify(bobsView.data),
  );
  const bobsOwn = await bob.client.from('goal_drafts').select('user_id');
  check(
    'and sees only his own drafts',
    (bobsOwn.data ?? []).every((row) => row.user_id === bob.id),
  );
  const own = await alice.client.from('goal_drafts').select('id');
  check('Alice can read her own draft', (own.data ?? []).length === 1);
  const direct = await alice.client
    .from('goal_drafts')
    .update({ turns: 0 })
    .eq('user_id', alice.id);
  check('a client cannot edit a draft directly', !!direct.error);
  const forged = await alice.client.rpc('discovery_try_consume', {
    p_user: alice.id,
    p_daily_limit: 99,
    p_per_minute: 99,
  });
  check('a client cannot call the usage limiter', !!forged.error);

  const everything = JSON.stringify([r, await mockLog()]);
  check(
    'no secret leaked into any response',
    !/service_role|sb_secret|SERVICE_ROLE/.test(everything),
  );
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log(failed === 0 ? '\nAll discovery checks passed.' : `\n${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
