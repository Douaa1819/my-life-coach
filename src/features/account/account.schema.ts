import { z } from 'zod';

/** Small set of failure kinds. The screen turns each into kind wording; raw text never shows. */
export type AccountErrorKind =
  | 'network'
  | 'rate_limited'
  | 'too_large'
  | 'reauth_required'
  | 'email_mismatch'
  | 'invalid_password'
  | 'unavailable';

export class AccountError extends Error {
  readonly kind: AccountErrorKind;

  constructor(kind: AccountErrorKind) {
    super(`Account request failed (${kind})`);
    this.name = 'AccountError';
    this.kind = kind;
  }
}

/** What the export function returns. Rows stay as stored; only the frame is checked. */
export const exportDocumentSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  about: z.string(),
  account: z.object({
    id: z.string(),
    email: z.string().nullable(),
    createdAt: z.string().nullable(),
    lastSignInAt: z.string().nullable(),
  }),
  data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  notIncluded: z.array(z.string()),
});
export type ExportDocument = z.infer<typeof exportDocumentSchema>;

export const deleteResultSchema = z.object({ deleted: z.literal(true) });

/** The two things a person types to delete their account. */
export const deleteConfirmationSchema = z.object({
  email: z.string().trim().min(1, 'Type your email address to confirm.'),
  password: z.string().min(1, 'Enter your password to confirm it is you.'),
});
export type DeleteConfirmation = z.infer<typeof deleteConfirmationSchema>;

export function emailsMatch(typed: string, accountEmail: string | null | undefined): boolean {
  if (!accountEmail) return false;
  return typed.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

/** A readable file name that carries the date but nothing personal. */
export function exportFileName(exportedAt: string): string {
  return `ai-coach-my-data-${exportedAt.slice(0, 10)}.json`;
}
