// Stylesheet imports (for example `import '@/global.css'` in the root layout) have no types of their own.
// Expo generates the same declaration in the git-ignored expo-env.d.ts the first time you start it;
// keeping it here means typecheck also works on a fresh clone and in CI.
declare module '*.css';
