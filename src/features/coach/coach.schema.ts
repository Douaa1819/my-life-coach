import { z } from 'zod';

import { type Tables } from '@/lib/supabase/database.types';

export const COACH_MESSAGE_MAX_LENGTH = 2000;
export const coachTones = ['gentle', 'direct', 'energetic'] as const;
export type CoachTone = (typeof coachTones)[number];

export const coachToneLabels: Record<CoachTone, string> = {
  gentle: 'Gentle',
  direct: 'Direct',
  energetic: 'Energetic',
};

export const starterPrompts = [
  'I am feeling unmotivated today',
  'Help me plan a small step',
  'I keep putting something off',
] as const;

type MessageRow = Tables<'coach_messages'>;

export const messageRowSchema = z
  .object({
    id: z.uuid(),
    conversation_id: z.uuid(),
    role: z.enum(['user', 'assistant']),
    content: z.string(),
    safety_flag: z.string().nullable(),
    created_at: z.string(),
  } satisfies { [Key in keyof Omit<MessageRow, 'user_id'>]: z.ZodType<MessageRow[Key]> })
  .transform((row) => ({
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    safetyFlag: row.safety_flag,
    createdAt: row.created_at,
  }));

export type CoachMessage = z.output<typeof messageRowSchema>;
export const messageListSchema = z.array(messageRowSchema);

export const suggestionRowSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    duration_minutes: z.number(),
    effort: z.number(),
    status: z.enum(['proposed', 'accepted', 'dismissed']),
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    durationMinutes: row.duration_minutes,
    effort: row.effort,
    status: row.status,
  }));

export type CoachSuggestion = z.output<typeof suggestionRowSchema>;
export const suggestionListSchema = z.array(suggestionRowSchema);

/** The function's suggestions have no status yet; they are always proposals. */
export const chatReplySchema = z
  .object({
    conversation_id: z.uuid(),
    reply: z.string(),
    suggestions: z
      .array(
        z.object({
          id: z.uuid(),
          title: z.string(),
          duration_minutes: z.number(),
          effort: z.number(),
        }),
      )
      .default([]),
    safety: z.string().optional(),
  })
  .transform((value) => ({
    conversationId: value.conversation_id,
    reply: value.reply,
    suggestions: value.suggestions.map((item) => ({
      id: item.id,
      title: item.title,
      durationMinutes: item.duration_minutes,
      effort: item.effort,
      status: 'proposed' as const,
    })),
    safety: value.safety ?? null,
  }));

export type ChatReply = z.output<typeof chatReplySchema>;

export const settingsRowSchema = z
  .object({
    share_goals: z.boolean(),
    share_habits: z.boolean(),
    share_checkins: z.boolean(),
    tone: z.enum(coachTones),
  })
  .transform((row) => ({
    shareGoals: row.share_goals,
    shareHabits: row.share_habits,
    shareCheckins: row.share_checkins,
    tone: row.tone,
  }));

export type CoachSettings = z.output<typeof settingsRowSchema>;

/** What a person who never opened the privacy controls has: nothing shared. */
export const DEFAULT_COACH_SETTINGS: CoachSettings = {
  shareGoals: false,
  shareHabits: false,
  shareCheckins: false,
  tone: 'gentle',
};

export type CoachErrorKind =
  'rate_limited' | 'quota_exceeded' | 'unavailable' | 'network' | 'invalid';

export class CoachError extends Error {
  readonly kind: CoachErrorKind;
  constructor(kind: CoachErrorKind) {
    super(`Coach request failed (${kind})`);
    this.name = 'CoachError';
    this.kind = kind;
  }
}

export function coachErrorMessage(error: unknown): string {
  const kind = error instanceof CoachError ? error.kind : 'unavailable';
  switch (kind) {
    case 'rate_limited':
      return "Let's slow down for a moment. Please try again in a minute.";
    case 'quota_exceeded':
      return "You've reached today's chat limit. Your coach will be back tomorrow.";
    case 'network':
      return "Can't reach the server. Check your connection and try again.";
    case 'invalid':
      return "That message couldn't be sent. Try rewording it.";
    default:
      return "Your coach can't answer right now. Nothing is wrong on your side. Please try again in a little while.";
  }
}
