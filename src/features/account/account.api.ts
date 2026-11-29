import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { getSupabaseClient } from '@/lib/supabase/client';

import {
  AccountError,
  type ExportDocument,
  deleteResultSchema,
  exportDocumentSchema,
} from './account.schema';

async function errorCode(error: FunctionsHttpError): Promise<string | undefined> {
  try {
    return ((await error.context.json()) as { error?: string }).error;
  } catch {
    return undefined;
  }
}

async function toAccountError(error: unknown): Promise<AccountError> {
  if (error instanceof FunctionsFetchError) return new AccountError('network');
  if (error instanceof FunctionsHttpError) {
    const code = await errorCode(error);
    if (code === 'rate_limited') return new AccountError('rate_limited');
    if (code === 'too_large') return new AccountError('too_large');
    if (code === 'reauth_required') return new AccountError('reauth_required');
    if (code === 'email_mismatch') return new AccountError('email_mismatch');
  }
  return new AccountError('unavailable');
}

/**
 * Asks the server for a copy of the signed-in person's data. Read as that person, so it can
 * only contain their own rows. The result stays in memory; nothing here writes it anywhere.
 */
export async function requestDataExport(): Promise<ExportDocument> {
  const { data, error } = await getSupabaseClient().functions.invoke('export-my-data');
  if (error) throw await toAccountError(error);
  const parsed = exportDocumentSchema.safeParse(data);
  if (!parsed.success) throw new AccountError('unavailable');
  return parsed.data;
}

/**
 * Proves it is the account owner by signing in again with the password. The password goes only
 * to the sign-in service and is not kept. This refreshes the "recent sign-in" the server needs.
 */
export async function confirmPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
  if (!error) return;
  if (error.status === 400 || error.status === 401 || error.code === 'invalid_credentials') {
    throw new AccountError('invalid_password');
  }
  if (error.name === 'AuthRetryableFetchError') throw new AccountError('network');
  throw new AccountError('unavailable');
}

/** Permanently deletes the account on the server. Does not touch the device. */
export async function deleteAccountOnServer(confirmEmail: string): Promise<void> {
  const { data, error } = await getSupabaseClient().functions.invoke('delete-account', {
    body: { confirm_email: confirmEmail },
  });
  if (error) throw await toAccountError(error);
  if (!deleteResultSchema.safeParse(data).success) throw new AccountError('unavailable');
}
