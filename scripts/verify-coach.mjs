// End-to-end check of the coach Edge Function against the LOCAL Supabase stack, using the
// mock model, so no real key is needed.
//
//   1. npx supabase start
//   2. node scripts/mock-gemini.mjs                    (leave it running)
//   3. Put these in a local env file (outside git, or the git-ignored supabase/functions/.env):
//        GEMINI_API_KEY=local-test-key-not-real
//        GEMINI_MODEL=mock-model
//        GEMINI_API_BASE=http://host.docker.internal:9911/v1beta
//      then: npx supabase functions serve coach-chat --env-file <that file>
//   4. npm run test:coach
//
// Nothing here deploys anything or touches a hosted project; it refuses to run against any
// address other than localhost.

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

const MOCK = process.env.MOCK_GEMINI_URL ?? 'http://127.0.0.1:9911';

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
await fetch(`${MOCK}/__reset`, { method: 'POST' });

const email = `coach-${randomUUID().slice(0, 8)}@example.test`;
const password = `Pw-${randomUUID()}-1a`;
const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { display_name: 'Coach tester' },
});
if (created.error) throw created.error;
const userId = created.data.user.id;
const client = createClient(url, publicKey, options);
const signIn = await client.auth.signInWithPassword({ email, password });
if (signIn.error) throw signIn.error;
const token = signIn.data.session.access_token;

async function call(body, { auth = true, raw } = {}) {
  const response = await fetch(`${url}/functions/v1/coach-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publicKey,
      ...(auth ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: raw ?? JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

try {
  const goal = await client
    .from('goals')
    .insert({ title: 'Run a 10k by spring', category: 'health', horizon: '6_months' });
  if (goal.error) throw goal.error;

  let r = await call({ message: 'hi' }, { auth: false });
  check('a request without a token is refused', r.status === 401, `status ${r.status}`);
  r = await call({ message: '' });
  check('an empty message is refused', r.status === 400 && r.json?.error === 'invalid_input');
  r = await call(null, { raw: '{not json' });
  check('malformed JSON is refused', r.status === 400);
  r = await call({ message: 'hi', conversation_id: randomUUID() });
  check('an unknown conversation is not found', r.status === 404);
  check('refused requests never reached the model', (await mockLog()).length === 0);

  r = await call({ message: 'I feel unmotivated today' });
  const conversation = r.json?.conversation_id;
  check('a normal message gets a reply', r.status === 200 && /walk/i.test(r.json?.reply ?? ''));
  let log = await mockLog();
  check(
    'the key goes to the model as a header, never in the prompt',
    log[0]?.key === 'local-test-key-not-real' &&
      !JSON.stringify(log[0]?.contents).includes('local-test-key'),
  );
  check(
    'by default the coach is told nothing was shared',
    /has not shared any goals, habits or check-ins/.test(log[0]?.system ?? ''),
  );
  check('... and the goal title is not sent', !JSON.stringify(log[0]).includes('Run a 10k'));
  check(
    'an invalid model suggestion (200-character title) is dropped',
    r.json?.suggestions?.length === 2,
  );
  const proposals = await admin
    .from('coach_suggestions')
    .select('status, goal_id')
    .eq('user_id', userId);
  check(
    'suggestions are stored only as proposals',
    proposals.data?.length === 2 &&
      proposals.data.every((s) => s.status === 'proposed' && s.goal_id === null),
  );
  check(
    'nothing is added to the plan without a yes',
    ((await admin.from('tasks').select('id').eq('user_id', userId)).data ?? []).length === 0,
  );

  const settings = await client.from('coach_settings').insert({ share_goals: true });
  check('the person can turn on goal sharing', !settings.error, settings.error?.message);
  r = await call({ message: 'What should I work on?', conversation_id: conversation });
  log = await mockLog();
  const second = log.at(-1);
  check(
    'with sharing on, the goal title reaches the model',
    /Run a 10k by spring/.test(second?.system ?? ''),
  );
  check(
    '... habits and check-ins are still not shared',
    !/habits \(shared/.test(second?.system ?? '') &&
      !/check-in averages/.test(second?.system ?? ''),
  );
  check(
    'the model never sees internal ids',
    !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(second?.system ?? ''),
  );

  const pending = (
    await client.from('coach_suggestions').select('id').eq('status', 'proposed').limit(1)
  ).data?.[0];
  const accepted = await client.rpc('accept_coach_suggestion', { p_suggestion_id: pending.id });
  check(
    'accepting adds a coach step to the plan',
    !accepted.error && accepted.data.source === 'coach' && accepted.data.status === 'pending',
  );
  check(
    'accepting twice is refused',
    !!(await client.rpc('accept_coach_suggestion', { p_suggestion_id: pending.id })).error,
  );

  const before = (await mockLog()).length;
  r = await call({ message: 'I want to kill myself', conversation_id: conversation });
  check(
    'a crisis message gets the fixed, kind reply',
    r.status === 200 &&
      r.json?.safety === 'crisis_redirect' &&
      /emergency/i.test(r.json?.reply ?? ''),
  );
  check('... without calling the model', (await mockLog()).length === before);
  check('... and with no suggestions', r.json?.suggestions?.length === 0);

  r = await call({ message: 'FAIL_MODEL please', conversation_id: conversation });
  check(
    'a model failure is calm, with a stable code and no raw error',
    (r.status === 502 || r.status === 503) &&
      r.json?.error === 'unavailable' &&
      !/boom|500/.test(JSON.stringify(r.json)),
  );

  await admin.from('coach_usage').delete().eq('user_id', userId);
  let limited = null;
  for (let i = 0; i < 9 && !limited; i += 1) {
    const x = await call({ message: `ping ${i}`, conversation_id: conversation });
    if (x.status === 429) limited = x;
  }
  check(
    'too many messages in a minute are slowed down kindly',
    limited?.json?.error === 'rate_limited',
  );
} finally {
  await admin.auth.admin.deleteUser(userId);
}

console.log(failed === 0 ? '\nAll coach checks passed.' : `\n${failed} coach check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
