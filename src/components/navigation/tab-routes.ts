import { type Href } from 'expo-router';

import { type IconName } from '@/components/ui';

/**
 * The typed-routes generator omits "/" when it runs on Windows (it strips
 * "/index" before normalizing backslashes), so the root href is cast once here.
 */
export const rootHref = '/' as Href;

/** Four tabs: Today, My goals, Coach, You. Routines open from My goals, not from the bar. */
export const tabRoutes = [
  { name: 'index', href: rootHref, label: 'Today', icon: 'home' },
  { name: 'goals', href: '/goals', label: 'My goals', icon: 'goals' },
  { name: 'coach', href: '/coach', label: 'Coach', icon: 'coach' },
  { name: 'profile', href: '/profile', label: 'You', icon: 'profile' },
] as const satisfies readonly {
  name: string;
  href: Href;
  label: string;
  icon: IconName;
}[];
