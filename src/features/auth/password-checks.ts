import { PASSWORD_MIN_LENGTH } from './auth.schema';

export type PasswordCheckKey = 'length' | 'letter' | 'number' | 'match';

export type PasswordCheck = { key: PasswordCheckKey; label: string; passed: boolean };

/**
 * The live checks under the new-password fields. They mirror the rules Supabase Auth and the
 * form schema enforce, so what a check says is what the server will accept. "Match" only
 * appears once the confirmation field has been touched.
 */
export function passwordChecks(password: string, confirmation: string): PasswordCheck[] {
  const checks: PasswordCheck[] = [
    {
      key: 'length',
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      passed: Array.from(password).length >= PASSWORD_MIN_LENGTH,
    },
    { key: 'letter', label: 'A letter', passed: /[A-Za-z]/.test(password) },
    { key: 'number', label: 'A number', passed: /[0-9]/.test(password) },
  ];
  if (confirmation !== '') {
    checks.push({
      key: 'match',
      label: 'Both passwords match',
      passed: password !== '' && password === confirmation,
    });
  }
  return checks;
}
