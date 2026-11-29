import { type PebbleMood } from '@/components/brand';

/**
 * The eight emotions a person can pick. `valence` is how pleasant it feels (1 to 5): the
 * database derives the 1 to 5 mood from the emotion with this same table, and a test keeps the
 * two in step. Energy and stress are separate questions.
 */
export const moodKeys = [
  'loved',
  'thrilled',
  'happy',
  'calm',
  'okay',
  'down',
  'overwhelmed',
  'frustrated',
] as const;
export type MoodKey = (typeof moodKeys)[number];

export type ParticleKind = 'hearts' | 'sparkles' | 'bubbles' | 'glow';

/** How the chosen emoji moves while it rests in its bubble. Each mood has its own character. */
export type IdleMotion = 'heartbeat' | 'bounce' | 'sway' | 'breathe' | 'float' | 'droop' | 'settle';

type Pair = readonly [string, string];

export type MoodDefinition = {
  key: MoodKey;
  emoji: string;
  label: string;
  valence: 1 | 2 | 3 | 4 | 5;
  /** Pebble listens and encourages; it never copies a low mood into a frown. */
  pebble: PebbleMood;
  particles: ParticleKind;
  idle: IdleMotion;
  /** A short, optional cue shown under the message; Pebble breathes slowly with it. */
  breathingHint?: string;
  /** Soft two-colour backdrop for the stage, light and dark. */
  gradient: { light: Pair; dark: Pair };
  /** Ring, glow and particle colour. */
  accent: { light: string; dark: string };
  /** Warm, short messages. Never a diagnosis, never pressure. */
  messages: readonly [string, string, string];
};

export const moods: readonly MoodDefinition[] = [
  {
    key: 'loved',
    emoji: '🥰',
    label: 'Loved',
    valence: 5,
    pebble: 'proud',
    particles: 'hearts',
    idle: 'heartbeat',
    gradient: { light: ['#FFE6EE', '#F3DBFF'], dark: ['#3F2440', '#2D2754'] },
    accent: { light: '#E66AA0', dark: '#F29BC2' },
    messages: [
      'What a warm feeling. Hold on to it for a moment.',
      'You deserve to feel this way. Let it fill you up.',
      'Love looks good on you today.',
    ],
  },
  {
    key: 'thrilled',
    emoji: '😍',
    label: 'Thrilled',
    valence: 5,
    pebble: 'celebrate',
    particles: 'sparkles',
    idle: 'bounce',
    gradient: { light: ['#FFE0EC', '#FFD3F0'], dark: ['#47213B', '#35224F'] },
    accent: { light: '#E0488A', dark: '#FF8BBF' },
    messages: [
      'Look at you glowing! Enjoy every bit of it.',
      'That sounds wonderful. What made today shine?',
      'Big joy deserves a big smile. I am cheering for you.',
    ],
  },
  {
    key: 'happy',
    emoji: '😊',
    label: 'Happy',
    valence: 4,
    pebble: 'encourage',
    particles: 'sparkles',
    idle: 'sway',
    gradient: { light: ['#FFF3CC', '#FFE2B0'], dark: ['#403317', '#3B2A3E'] },
    accent: { light: '#E0A21F', dark: '#F5CB6B' },
    messages: [
      'Lovely to hear. A good day is worth noticing.',
      'Your happiness is contagious. Keep that smile going.',
      'Nice. A happy day makes the next step easy.',
    ],
  },
  {
    key: 'calm',
    emoji: '😌',
    label: 'Calm',
    valence: 4,
    pebble: 'rest',
    particles: 'bubbles',
    idle: 'breathe',
    breathingHint: 'Breathe in as Pebble grows, out as it settles.',
    gradient: { light: ['#DDF3F0', '#D3E6FF'], dark: ['#15363A', '#1F2B4F'] },
    accent: { light: '#3FA39A', dark: '#7FD6CC' },
    messages: [
      'Steady and peaceful. That is a real strength.',
      'Take a slow breath and enjoy the quiet.',
      'Calm days build the best foundations.',
    ],
  },
  {
    key: 'okay',
    emoji: '😐',
    label: 'Okay',
    valence: 3,
    pebble: 'idle',
    particles: 'glow',
    idle: 'float',
    gradient: { light: ['#EFEAF9', '#E3DFF1'], dark: ['#2A2640', '#232036'] },
    accent: { light: '#8C84B5', dark: '#B5AEDB' },
    messages: [
      'Okay is perfectly fine. Not every day needs to be a big one.',
      'An ordinary day still counts. I am here with you.',
      'Steady is good. One small step is plenty.',
    ],
  },
  {
    key: 'down',
    emoji: '😔',
    label: 'Down',
    valence: 2,
    pebble: 'encourage',
    particles: 'glow',
    idle: 'droop',
    gradient: { light: ['#E2E7FB', '#D8DCF4'], dark: ['#242A4A', '#262142'] },
    accent: { light: '#6F7BC4', dark: '#9CA7EB' },
    messages: [
      'I am sorry it feels heavy. You do not have to fix anything today.',
      'Thank you for telling me. Be gentle with yourself.',
      'Hard days pass. I am right here, and a tiny step is enough.',
    ],
  },
  {
    key: 'overwhelmed',
    emoji: '😫',
    label: 'Overwhelmed',
    valence: 1,
    pebble: 'sleepy',
    particles: 'bubbles',
    idle: 'breathe',
    breathingHint: 'One slow breath with Pebble: in as it grows, out as it settles.',
    gradient: { light: ['#ECE2F8', '#DDD3F1'], dark: ['#2E2348', '#241F3D'] },
    accent: { light: '#8E6BC9', dark: '#B79BEB' },
    messages: [
      'That is a lot to carry. Let us make today smaller.',
      'Pause for one slow breath. You can do less today, and that is okay.',
      'You are not behind. Rest counts too.',
    ],
  },
  {
    key: 'frustrated',
    emoji: '😡',
    label: 'Frustrated',
    valence: 2,
    pebble: 'thinking',
    particles: 'glow',
    idle: 'settle',
    gradient: { light: ['#FFE6DC', '#FFD3C9'], dark: ['#47271F', '#3A2434'] },
    accent: { light: '#E0674A', dark: '#FF9A82' },
    messages: [
      'Frustration is a signal, not a flaw. I am listening.',
      'That sounds really annoying. It is okay to feel it.',
      'Let it out, take a breath, and we can pick one calm step together.',
    ],
  },
];

const byKey = new Map(moods.map((mood) => [mood.key, mood]));

export function getMood(key: MoodKey): MoodDefinition {
  return byKey.get(key) as MoodDefinition;
}

/** Picks one of the three messages, rotating each time the same mood is chosen again. */
export function moodMessage(mood: MoodDefinition, round: number): string {
  return mood.messages[Math.abs(round) % mood.messages.length] as string;
}

export const NEUTRAL_GRADIENT = {
  light: ['#F3F0FF', '#EAE5FB'],
  dark: ['#26213F', '#1D1A33'],
} as const;
