import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { Pebble } from '@/components/brand';
import {
  Button,
  Card,
  CoachBubble,
  ErrorState,
  InlineMessage,
  LoadingState,
  Screen,
  Text,
  TextField,
} from '@/components/ui';
import { radius, spacing, useTheme } from '@/design';
import { taskEffortLabels, type TaskEffort } from '@/features/tasks/task.schema';

import { CoachPrivacy } from '../components/coach-privacy';
import {
  COACH_MESSAGE_MAX_LENGTH,
  coachErrorMessage,
  starterPrompts,
  type CoachMessage,
} from '../coach.schema';
import {
  useCoachConversation,
  useDecideSuggestion,
  useProposedSuggestions,
  useSendCoachMessage,
} from '../use-coach';

/** The AI coach: a short, kind conversation. Nothing it suggests happens unless you say yes. */
export function CoachScreen() {
  const { colors } = useTheme();
  const conversation = useCoachConversation();
  const suggestions = useProposedSuggestions();
  const send = useSendCoachMessage();
  const decide = useDecideSuggestion();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);

  if (conversation.isPending) {
    return (
      <Screen scroll={false}>
        <LoadingState label="Opening your conversation" />
      </Screen>
    );
  }

  if (conversation.isError) {
    return (
      <Screen scroll={false}>
        <ErrorState
          message="We couldn't open your conversation. Your messages are safe. Try again in a moment."
          onRetry={() => void conversation.refetch()}
        />
      </Screen>
    );
  }

  const { conversationId, messages } = conversation.data;
  const proposed = suggestions.data ?? [];
  const trimmed = draft.trim();

  function submit(text: string) {
    const message = text.trim();
    if (message === '' || send.isPending) return;
    setPending(message);
    setDraft('');
    send.mutate(
      { message, conversationId },
      {
        onSuccess: () => setPending(null),
        onError: () => {
          setPending(null);
          setDraft(message);
        },
      },
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={conversation.isRefetching}
          onRefresh={() => void conversation.refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }>
      <Text variant="title" role="heading">
        Coach
      </Text>

      <CoachPrivacy />

      {messages.length === 0 && pending === null ? (
        <Card tone="primary">
          <View style={styles.empty}>
            <Pebble size={96} mood="encourage" />
            <Text variant="title" style={styles.center}>
              Hi, I&apos;m Pebble.
            </Text>
            <Text style={styles.center} color="textSecondary">
              Tell me what is on your mind. I will not judge, and you decide what happens next.
            </Text>
            <View style={styles.starters}>
              {starterPrompts.map((prompt) => (
                <Button
                  key={prompt}
                  label={prompt}
                  variant="tonal"
                  onPress={() => submit(prompt)}
                  disabled={send.isPending}
                />
              ))}
            </View>
          </View>
        </Card>
      ) : (
        <View style={styles.thread} accessibilityLiveRegion="polite">
          {messages.map((message) => (
            <Bubble key={message.id} message={message} />
          ))}
          {pending !== null && <Bubble message={optimistic(pending)} />}
          {send.isPending && (
            <Text variant="caption" color="textSecondary">
              Pebble is thinking…
            </Text>
          )}
        </View>
      )}

      {proposed.length > 0 && (
        <View style={styles.suggestions}>
          <Text variant="headline">Ideas for today</Text>
          {proposed.map((item) => (
            <Card key={item.id} padding="md">
              <View style={styles.stack}>
                <Text variant="bodyStrong">{item.title}</Text>
                <Text variant="caption" color="textSecondary">
                  {item.durationMinutes} min ·{' '}
                  {taskEffortLabels[item.effort as TaskEffort] ?? 'Steady'}
                </Text>
                <View style={styles.row}>
                  <Button
                    label="Add to today"
                    variant="tonal"
                    onPress={() => decide.mutate({ id: item.id, accept: true })}
                    disabled={decide.isPending}
                  />
                  <Button
                    label="Not now"
                    variant="ghost"
                    onPress={() => decide.mutate({ id: item.id, accept: false })}
                    disabled={decide.isPending}
                  />
                </View>
              </View>
            </Card>
          ))}
          {decide.isError && (
            <InlineMessage tone="danger" message="That didn't go through. Please try again." />
          )}
        </View>
      )}

      {send.isError && <InlineMessage tone="info" message={coachErrorMessage(send.error)} />}

      <View style={styles.composer}>
        <TextField
          label="Message your coach"
          value={draft}
          onChangeText={setDraft}
          placeholder="What is on your mind?"
          multiline
          maxLength={COACH_MESSAGE_MAX_LENGTH}
          editable={!send.isPending}
        />
        <Button
          label="Send"
          onPress={() => submit(draft)}
          disabled={trimmed === '' || send.isPending}
          loading={send.isPending}
        />
      </View>

      <Text variant="caption" color="textSecondary" style={styles.center}>
        Pebble is an AI coach, not a therapist or a doctor. If you are in danger, please contact
        your local emergency number.
      </Text>
    </Screen>
  );
}

function optimistic(content: string): CoachMessage {
  return {
    id: 'pending',
    conversationId: 'pending',
    role: 'user',
    content,
    safetyFlag: null,
    createdAt: '',
  };
}

function Bubble({ message }: { message: CoachMessage }) {
  const { colors } = useTheme();
  if (message.role === 'assistant') return <CoachBubble message={message.content} />;
  return (
    <View style={styles.userRow}>
      <View
        accessible
        aria-label={`You: ${message.content}`}
        style={[styles.userBubble, { backgroundColor: colors.surfaceMuted }]}>
        <Text>{message.content}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  starters: {
    gap: spacing.xs,
    alignSelf: 'stretch',
  },
  thread: {
    gap: spacing.sm,
  },
  userRow: {
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '85%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
  },
  suggestions: {
    gap: spacing.sm,
  },
  stack: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  composer: {
    gap: spacing.sm,
  },
});
