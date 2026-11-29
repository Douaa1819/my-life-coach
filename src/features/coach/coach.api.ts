import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { getSupabaseClient } from '@/lib/supabase/client';
import { toDataAccessError } from '@/lib/supabase/data-access-error';

import {
  type ChatReply,
  type CoachMessage,
  type CoachSettings,
  type CoachSuggestion,
  CoachError,
  DEFAULT_COACH_SETTINGS,
  chatReplySchema,
  messageListSchema,
  settingsRowSchema,
  suggestionListSchema,
} from './coach.schema';

const SETTINGS_COLUMNS = 'share_goals, share_habits, share_checkins, tone';

/**
 * Sends one message to the coach. The coach runs in a server function that holds the AI key;
 * the app never sees it. Errors become a small set of kinds with kind wording, never raw text.
 */
export async function sendCoachMessage(input: {
  message: string;
  conversationId: string | null;
}): Promise<ChatReply> {
  const { data, error } = await getSupabaseClient().functions.invoke('coach-chat', {
    body: {
      message: input.message,
      ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
    },
  });

  if (error) {
    if (error instanceof FunctionsFetchError) throw new CoachError('network');
    if (error instanceof FunctionsHttpError) {
      let code: string | undefined;
      try {
        code = ((await error.context.json()) as { error?: string }).error;
      } catch {
        code = undefined;
      }
      if (code === 'rate_limited') throw new CoachError('rate_limited');
      if (code === 'quota_exceeded') throw new CoachError('quota_exceeded');
      if (code === 'invalid_input') throw new CoachError('invalid');
    }
    throw new CoachError('unavailable');
  }

  const parsed = chatReplySchema.safeParse(data);
  if (!parsed.success) throw new CoachError('unavailable');
  return parsed.data;
}

/** The newest conversation's messages, oldest first. Empty when there is none yet. */
export async function getLatestConversation(): Promise<{
  conversationId: string | null;
  messages: CoachMessage[];
}> {
  const client = getSupabaseClient();
  const { data: conversation, error } = await client
    .from('coach_conversations')
    .select('id')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw toDataAccessError(error);
  if (!conversation) return { conversationId: null, messages: [] };

  const { data, error: messagesError } = await client
    .from('coach_messages')
    .select('id, conversation_id, role, content, safety_flag, created_at')
    .eq('conversation_id', conversation.id)
    .order('created_at', { ascending: true });
  if (messagesError) throw toDataAccessError(messagesError);
  return { conversationId: conversation.id, messages: messageListSchema.parse(data) };
}

/** Steps the coach proposed and the person has not answered yet. */
export async function listProposedSuggestions(): Promise<CoachSuggestion[]> {
  const { data, error } = await getSupabaseClient()
    .from('coach_suggestions')
    .select('id, title, duration_minutes, effort, status')
    .eq('status', 'proposed')
    .order('created_at', { ascending: true });
  if (error) throw toDataAccessError(error);
  return suggestionListSchema.parse(data);
}

export async function acceptSuggestion(id: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('accept_coach_suggestion', {
    p_suggestion_id: id,
  });
  if (error) throw toDataAccessError(error);
}

export async function dismissSuggestion(id: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('dismiss_coach_suggestion', {
    p_suggestion_id: id,
  });
  if (error) throw toDataAccessError(error);
}

/** A person who never opened the privacy controls shares nothing. */
export async function getCoachSettings(): Promise<CoachSettings> {
  const { data, error } = await getSupabaseClient()
    .from('coach_settings')
    .select(SETTINGS_COLUMNS)
    .maybeSingle();
  if (error) throw toDataAccessError(error);
  return data ? settingsRowSchema.parse(data) : DEFAULT_COACH_SETTINGS;
}

export async function saveCoachSettings(settings: CoachSettings): Promise<CoachSettings> {
  const { data, error } = await getSupabaseClient()
    .from('coach_settings')
    .upsert(
      {
        share_goals: settings.shareGoals,
        share_habits: settings.shareHabits,
        share_checkins: settings.shareCheckins,
        tone: settings.tone,
      },
      { onConflict: 'user_id' },
    )
    .select(SETTINGS_COLUMNS)
    .single();
  if (error) throw toDataAccessError(error);
  return settingsRowSchema.parse(data);
}

/** Removes every conversation, and with it every message the coach kept. */
export async function deleteAllConversations(): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('coach_conversations')
    .delete()
    .not('id', 'is', null);
  if (error) throw toDataAccessError(error);
}
