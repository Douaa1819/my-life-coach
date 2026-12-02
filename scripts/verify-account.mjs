// End-to-end check of account export and deletion against the LOCAL Supabase stack only.
//
//   1. npx supabase start
//   2. npx supabase functions serve        (leave it running; these two functions need no secrets)
//   3. npm run test:account
//
// It creates throwaway users, checks the export contains only the caller's rows, checks the
// rate limit, the confirmation rules and the deletion, then removes everything it created.
// It refuses to run against any address other than localhost and never deploys anything.

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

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

async function makeUser(label) {
  const email = `${label}-${randomUUID().slice(0, 8)}@example.test`;
  const password = `Pw-${randomUUID()}-1a`;
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: label },
  });
  if (created.error) throw created.error;
  const client = createClient(url, publicKey, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return {
    id: created.data.user.id,
    email,
    password,
    client,
    token: signIn.data.session.access_token,
  };
}

async function call(name, person, body) {
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publicKey,
      ...(person ? { Authorization: `Bearer ${person.token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json, headers: response.headers };
}

const created = [];
try {
  const alice = await makeUser('alice');
  const bob = await makeUser('bob');
  created.push(alice.id, bob.id);

  for (const [person, tag] of [
    [alice, 'Alice'],
    [bob, 'Bob'],
  ]) {
    const goal = await person.client
      .from('goals')
      .insert({ title: `${tag} goal`, category: 'health', horizon: '1_year' });
    if (goal.error) throw goal.error;
    const checkin = await person.client.rpc('log_checkin', {
      p_emotion: 'happy',
      p_note: `${tag} private note`,
    });
    if (checkin.error) throw checkin.error;
  }

  // Preferences saved on the account must travel with the export.
  const prefs = await alice.client
    .from('profiles')
    .update({ appearance: 'dark', language: 'ar', avatar: 'pebble_girl' })
    .eq('id', alice.id);
  if (prefs.error) throw prefs.error;

  // Export ----------------------------------------------------------------------------------
  let r = await call('export-my-data', null);
  check('export without a token is refused', r.status === 401, `status ${r.status}`);

  r = await call('export-my-data', alice);
  check(
    'export works for the signed-in person',
    r.status === 200 && r.json?.schemaVersion === 1,
    `status ${r.status}`,
  );
  check('the response is marked no-store', /no-store/.test(r.headers.get('cache-control') ?? ''));
  const text = JSON.stringify(r.json);
  check(
    "it contains Alice's goal and check-in note",
    text.includes('Alice goal') && text.includes('Alice private note'),
  );
  check("it never contains Bob's data", !text.includes('Bob'));
  check('it reports the account email', r.json?.account?.email === alice.email);
  check(
    'it never contains a password hash or token',
    !/encrypted_password|refresh_token|access_token|service_role/i.test(text),
  );
  check('it has every section', Object.keys(r.json?.data ?? {}).length === 18);
  const exportedProfile = r.json?.data?.profile?.[0];
  check(
    'it includes her appearance, language and avatar',
    exportedProfile?.appearance === 'dark' &&
      exportedProfile?.language === 'ar' &&
      exportedProfile?.avatar === 'pebble_girl',
    JSON.stringify({
      appearance: exportedProfile?.appearance,
      language: exportedProfile?.language,
      avatar: exportedProfile?.avatar,
    }),
  );

  r = await call('export-my-data', alice);
  check(
    'a second export right away is rate limited',
    r.status === 429 && r.json?.error === 'rate_limited',
    `status ${r.status}`,
  );
  r = await call('export-my-data', bob);
  check('another person can still export', r.status === 200);

  // Deletion --------------------------------------------------------------------------------
  r = await call('delete-account', null, { confirm_email: alice.email });
  check('deletion without a token is refused', r.status === 401);
  r = await call('delete-account', alice, {});
  check(
    'deletion without the typed email is refused',
    r.status === 400 && r.json?.error === 'invalid_input',
  );
  r = await call('delete-account', alice, { confirm_email: bob.email });
  check(
    "deletion with someone else's email is refused",
    r.status === 403 && r.json?.error === 'email_mismatch',
  );

  const stillThere = await admin.auth.admin.getUserById(alice.id);
  check('nothing was deleted by those refusals', !!stillThere.data.user);

  // A session that signed in long ago must sign in again.
  const old = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  execFileSync(
    'docker',
    [
      'exec',
      'supabase_db_AI_Coach',
      'psql',
      '-U',
      'postgres',
      '-c',
      `update auth.users set last_sign_in_at = '${old}' where id = '${alice.id}'`,
    ],
    { stdio: 'ignore' },
  );
  r = await call('delete-account', alice, { confirm_email: alice.email });
  check(
    'a stale sign-in must re-authenticate first',
    r.status === 403 && r.json?.error === 'reauth_required',
    `status ${r.status} ${r.json?.error}`,
  );

  const again = await createClient(url, publicKey, options).auth.signInWithPassword({
    email: alice.email,
    password: alice.password,
  });
  alice.token = again.data.session.access_token;
  r = await call('delete-account', alice, { confirm_email: ` ${alice.email.toUpperCase()} ` });
  check(
    'after signing in again the right email deletes the account',
    r.status === 200 && r.json?.deleted === true,
    `status ${r.status} ${r.json?.error}`,
  );

  const gone = await admin.auth.admin.getUserById(alice.id);
  check('the account no longer exists', !gone.data.user);
  for (const table of ['goals', 'daily_checkins', 'profiles', 'account_export_requests']) {
    const column = table === 'profiles' ? 'id' : 'user_id';
    const rows = await admin
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq(column, alice.id);
    check(`no ${table} rows remain for her`, rows.count === 0, `count ${rows.count}`);
  }
  const signInAgain = await createClient(url, publicKey, options).auth.signInWithPassword({
    email: alice.email,
    password: alice.password,
  });
  check('she cannot sign in any more', !!signInAgain.error);
  r = await call('export-my-data', alice);
  check('her old token no longer works', r.status === 401, `status ${r.status}`);

  const bobGoals = await admin
    .from('goals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', bob.id);
  check('Bob is untouched', bobGoals.count === 1);
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id).catch(() => {});
}

console.log(failed === 0 ? '\nAll account checks passed.' : `\n${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
