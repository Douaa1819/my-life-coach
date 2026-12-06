import { passwordChecks } from '../password-checks';

const status = (password: string, confirmation = '') =>
  Object.fromEntries(passwordChecks(password, confirmation).map((c) => [c.key, c.passed]));

describe('passwordChecks', () => {
  test('starts with three unmet checks and no match check', () => {
    expect(passwordChecks('', '').map((c) => c.key)).toEqual(['length', 'letter', 'number']);
    expect(status('')).toEqual({ length: false, letter: false, number: false });
  });

  test('follows what the person types', () => {
    expect(status('abc1')).toEqual({ length: false, letter: true, number: true });
    expect(status('abcdefgh')).toEqual({ length: true, letter: true, number: false });
    expect(status('12345678')).toEqual({ length: true, letter: false, number: true });
    expect(status('River-Stone-42')).toEqual({ length: true, letter: true, number: true });
  });

  test('counts characters, not bytes', () => {
    expect(status('é1é1é1é')).toMatchObject({ length: false });
    expect(status('é1é1é1é1')).toMatchObject({ length: true });
  });

  test('adds the match check once the confirmation has text', () => {
    expect(status('River-Stone-42', 'River')).toMatchObject({ match: false });
    expect(status('River-Stone-42', 'River-Stone-42')).toMatchObject({ match: true });
    expect(status('', 'x')).toMatchObject({ match: false });
  });
});
