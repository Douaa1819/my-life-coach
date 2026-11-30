// Pure rules for account deletion and data export. No Deno or network code lives here, so the
// same file is unit-tested by Jest (src/features/account/__tests__/account-core.test.ts) and
// imported by the Edge Functions. See docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md.

export const EXPORT_SCHEMA_VERSION = 1;

/** A deletion needs a sign-in this recent, so a stolen idle session cannot delete an account. */
export const REAUTH_WINDOW_MS = 10 * 60 * 1000;

/** Rows are fetched in pages; a person above this many rows in one table gets a clear error. */
export const EXPORT_PAGE_SIZE = 1000;
export const EXPORT_MAX_ROWS_PER_TABLE = 20_000;

/**
 * Every table that holds personal data, in the order the export lists them. `order` is a column
 * that keeps paging stable. `xp_rules` is global and not personal, so it is not here. Auth data
 * (password hash, sessions) is never exported.
 */
export const EXPORT_TABLES = [
  { key: 'profile', table: 'profiles', order: 'id' },
  { key: 'preferences', table: 'user_preferences', order: 'user_id' },
  { key: 'goals', table: 'goals', order: 'id' },
  { key: 'planItems', table: 'plan_items', order: 'id' },
  { key: 'tasks', table: 'tasks', order: 'id' },
  { key: 'habits', table: 'habits', order: 'id' },
  { key: 'habitCheckins', table: 'habit_checkins', order: 'id' },
  { key: 'checkins', table: 'daily_checkins', order: 'id' },
  { key: 'weeklyReviews', table: 'weekly_reviews', order: 'id' },
  { key: 'planAdjustments', table: 'plan_adjustments', order: 'id' },
  { key: 'xpLedger', table: 'xp_ledger', order: 'id' },
  { key: 'reminderPreferences', table: 'notification_preferences', order: 'user_id' },
  { key: 'coachSettings', table: 'coach_settings', order: 'user_id' },
  { key: 'coachConversations', table: 'coach_conversations', order: 'id' },
  { key: 'coachMessages', table: 'coach_messages', order: 'id' },
  { key: 'coachSuggestions', table: 'coach_suggestions', order: 'id' },
  { key: 'coachUsage', table: 'coach_usage', order: 'usage_date' },
  { key: 'goalDrafts', table: 'goal_drafts', order: 'id' },
] as const;

export type ExportKey = (typeof EXPORT_TABLES)[number]['key'];

export type ExportAccount = {
  id: string;
  email: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
};

export type ExportDocument = {
  schemaVersion: number;
  exportedAt: string;
  about: string;
  account: ExportAccount;
  data: Record<ExportKey, Record<string, unknown>[]>;
  notIncluded: string[];
};

export const EXPORT_ABOUT =
  'A copy of the personal data AI Coach stores about this account. Column names are the ' +
  'names used in the database. Dates are ISO 8601 (UTC). Check-in notes, coach messages and ' +
  'goals are included exactly as you wrote them.';

export const EXPORT_NOT_INCLUDED = [
  'Your password. It is stored only as a one-way hash by the sign-in provider and cannot be read back.',
  'Sign-in sessions and security tokens.',
  'Sound, vibration and motion preferences and scheduled reminders. They live on your device only.',
  'Global app rules that are not about you (for example how much XP an action is worth).',
  'Technical counters that only enforce rate limits (export and AI conversation call times).',
];

export function buildExport(input: {
  account: ExportAccount;
  tables: Partial<Record<ExportKey, Record<string, unknown>[]>>;
  now: Date;
}): ExportDocument {
  const data = {} as ExportDocument['data'];
  for (const { key } of EXPORT_TABLES) data[key] = input.tables[key] ?? [];
  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: input.now.toISOString(),
    about: EXPORT_ABOUT,
    account: input.account,
    data,
    notIncluded: EXPORT_NOT_INCLUDED,
  };
}

/** The body of a delete request: the person types their email to confirm. */
export function parseDeleteRequest(body: unknown): { confirmEmail: string } | null {
  if (typeof body !== 'object' || body === null) return null;
  const value = (body as { confirm_email?: unknown }).confirm_email;
  if (typeof value !== 'string') return null;
  const confirmEmail = value.trim();
  if (confirmEmail.length === 0 || confirmEmail.length > 320) return null;
  return { confirmEmail };
}

/** Email addresses are compared without regard to case or surrounding spaces. */
export function emailsMatch(typed: string, accountEmail: string | null | undefined): boolean {
  if (!accountEmail) return false;
  return typed.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

/** True when the person signed in (with their password) within the window. */
export function isRecentSignIn(
  lastSignInAt: string | null | undefined,
  now: number,
  windowMs: number = REAUTH_WINDOW_MS,
): boolean {
  if (!lastSignInAt) return false;
  const signedInAt = Date.parse(lastSignInAt);
  if (Number.isNaN(signedInAt)) return false;
  const age = now - signedInAt;
  // A time in the future (clock skew beyond a minute) is not trusted.
  return age >= -60_000 && age <= windowMs;
}

export type DeleteDecision =
  | { ok: true }
  | { ok: false; status: 400 | 403; code: 'invalid_input' | 'email_mismatch' | 'reauth_required' };

/** Every check a deletion must pass, in one place, so it is the same in tests and in the function. */
export function decideDeletion(input: {
  body: unknown;
  accountEmail: string | null | undefined;
  lastSignInAt: string | null | undefined;
  now: number;
}): DeleteDecision {
  const request = parseDeleteRequest(input.body);
  if (!request) return { ok: false, status: 400, code: 'invalid_input' };
  if (!emailsMatch(request.confirmEmail, input.accountEmail)) {
    return { ok: false, status: 403, code: 'email_mismatch' };
  }
  if (!isRecentSignIn(input.lastSignInAt, input.now)) {
    return { ok: false, status: 403, code: 'reauth_required' };
  }
  return { ok: true };
}
