// Sends ONE message to the coach Edge Function running on your LOCAL Supabase stack and prints
// the reply, so you can try the real Gemini model without the app.
//
//   node scripts/try-coach.mjs "I feel unmotivated today"            # nothing shared
//   node scripts/try-coach.mjs "What should I work on?" --share-goals  # shares a sample goal
//
// It creates a throwaway local user, then deletes it (and its data) when finished. It refuses to
// run against anything except localhost. It never reads or prints your Gemini key: the key is
// only ever read by the function itself, from the env file you pass to `functions serve`.
// Setup steps: docs/LOCAL_GEMINI_TESTING.md

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const shareGoals = args.includes('--share-goals');
const message =
  args.find((arg) => !arg.startsWith('--')) ??
  'I feel unmotivated today. Could you suggest one small step?';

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
  if (!url || !publicKey || !adminKey) throw new Error('The local Supabase stack is not running.');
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

const email = `try-coach-${randomUUID().slice(0, 8)}@example.test`;
const password = `Pw-${randomUUID()}-1a`;
const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { display_name: 'Coach tester' },
});
if (created.error) throw created.error;
const userId = created.data.user.id;

try {
  const client = createClient(url, publicKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;

  if (shareGoals) {
    const goal = await client
      .from('goals')
      .insert({ title: 'Run a 10k by spring', category: 'health', horizon: '6_months' });
    if (goal.error) throw goal.error;
    const settings = await client.from('coach_settings').insert({ share_goals: true });
    if (settings.error) throw settings.error;
  }

  const response = await fetch(`${url}/functions/v1/coach-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publicKey,
      Authorization: `Bearer ${signIn.data.session.access_token}`,
    },
    body: JSON.stringify({ message }),
  });
  const body = await response.json().catch(() => null);

  console.log(`You:   ${message}`);
  console.log(`Shared with the coach: ${shareGoals ? 'a sample goal' : 'nothing'}`);
  console.log(`HTTP ${response.status}`);
  if (response.ok) {
    console.log(`Coach: ${body.reply}`);
    if (body.suggestions?.length) {
      console.log('Suggested steps (proposals only, nothing was added to a plan):');
      for (const step of body.suggestions) {
        console.log(`  - ${step.title} (${step.duration_minutes} min, effort ${step.effort})`);
      }
    }
    if (body.safety) console.log(`Safety path: ${body.safety}`);
  } else {
    console.log(`Error code: ${body?.error ?? 'unknown'}`);
    if (response.status === 503 || response.status === 502) {
      console.log(
        'The function could not reach the model. Check that the env file passed to `functions serve`\n' +
          'has GEMINI_API_KEY and GEMINI_MODEL, and read the function terminal for the reason.',
      );
    }
  }
} finally {
  await admin.auth.admin.deleteUser(userId);
}
