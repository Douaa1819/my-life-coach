import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Button, Card, InlineMessage, PillGroup, Text } from '@/components/ui';
import { spacing, useTheme } from '@/design';

import { type CoachSettings, type CoachTone, coachToneLabels, coachTones } from '../coach.schema';
import { useCoachSettings, useDeleteConversations, useSaveCoachSettings } from '../use-coach';

type Row = { key: 'shareGoals' | 'shareHabits' | 'shareCheckins'; title: string; hint: string };

const rows: Row[] = [
  {
    key: 'shareGoals',
    title: "Goals and today's steps",
    hint: 'Titles only, so your coach can give relevant ideas.',
  },
  { key: 'shareHabits', title: 'Routines', hint: 'Names only. Never your streaks.' },
  {
    key: 'shareCheckins',
    title: 'Check-in averages',
    hint: 'Averages from the last week. Never your notes.',
  },
];

/**
 * What the coach may see. Everything starts off. The summary line always says plainly what is
 * shared, and the person can delete every conversation here.
 */
export function CoachPrivacy() {
  const { colors } = useTheme();
  const settings = useCoachSettings();
  const save = useSaveCoachSettings();
  const remove = useDeleteConversations();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!settings.data) return null;
  const current = settings.data;
  const sharing = rows.filter((row) => current[row.key]).map((row) => row.title.toLowerCase());
  const summary =
    sharing.length === 0
      ? "Your coach can't see your goals, routines or check-ins."
      : `Your coach can see: ${sharing.join(', ')}.`;

  const update = (change: Partial<CoachSettings>) => save.mutate({ ...current, ...change });

  return (
    <Card tone="muted" padding="md">
      <View style={styles.stack}>
        <View style={styles.row}>
          <Text variant="bodySmall" style={styles.grow}>
            {summary}
          </Text>
          <Button
            label={open ? 'Done' : 'Change'}
            variant="ghost"
            onPress={() => setOpen((value) => !value)}
          />
        </View>

        {open && (
          <View style={styles.stack}>
            {rows.map((row) => (
              <View key={row.key} style={styles.row}>
                <View style={styles.grow}>
                  <Text variant="bodySmall" style={{ color: colors.text }}>
                    {row.title}
                  </Text>
                  <Text variant="caption" color="textSecondary">
                    {row.hint}
                  </Text>
                </View>
                <Switch
                  value={current[row.key]}
                  onValueChange={(value) => update({ [row.key]: value })}
                  aria-label={row.title}
                  trackColor={{ true: colors.successCheck, false: colors.border }}
                  thumbColor={colors.surface}
                />
              </View>
            ))}
            <PillGroup
              label="How your coach speaks"
              options={coachTones.map((tone) => ({ value: tone, label: coachToneLabels[tone] }))}
              selected={current.tone}
              onSelect={(tone: CoachTone) => update({ tone })}
            />
            <Text variant="caption" color="textSecondary">
              Nothing is shared unless you switch it on. You can change this any time.
            </Text>
            {save.isError && (
              <InlineMessage tone="danger" message="We couldn't save that. Please try again." />
            )}
            {confirming ? (
              <View style={styles.row}>
                <Button
                  label="Delete everything"
                  variant="destructive"
                  onPress={() =>
                    remove.mutate(undefined, { onSuccess: () => setConfirming(false) })
                  }
                  loading={remove.isPending}
                />
                <Button label="Keep" variant="ghost" onPress={() => setConfirming(false)} />
              </View>
            ) : (
              <Button
                label="Delete my conversations"
                variant="ghost"
                onPress={() => setConfirming(true)}
              />
            )}
            {confirming && (
              <Text variant="caption" color="textSecondary">
                This removes every message you and your coach shared. It can&apos;t be undone.
              </Text>
            )}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  grow: {
    flex: 1,
    gap: 2,
  },
});
