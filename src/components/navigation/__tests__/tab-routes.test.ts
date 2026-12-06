import { tabRoutes } from '../tab-routes';

describe('tabRoutes', () => {
  test('the bar has four tabs, in the approved order and wording', () => {
    expect(tabRoutes.map((tab) => tab.label)).toEqual(['Today', 'My goals', 'Coach', 'You']);
  });

  test('routines are not a tab: they open from My goals', () => {
    expect(tabRoutes.map((tab) => tab.name as string)).not.toContain('habits');
  });
});
