import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import { motion, spacing, useTheme } from '@/design';

import { getMood } from '../moods';
import { useWeekCheckins } from '../use-checkins';
import { lastSevenDays } from '../week';

const CIRCLE = 38;

/**
 * "Your week": the faces the person really picked over the last seven days, today on the right.
 * Only saved check-ins appear. A day with no check-in is a quiet empty circle: it is not a gap
 * to fill or a streak to protect, and nothing is shown at all until there is at least one real
 * entry, so it never nags and never invents anything.
 */
export function MoodWeek({ localDate }: { localDate: string }) {
  const { colors } = useTheme();
  const week = useWeekCheckins(localDate);

  const entries = week.data ?? [];
  if (entries.length === 0) return null;

  const byDate = new Map(entries.map((entry) => [entry.localDate, entry]));

  return (
    <View style={styles.wrap} role="group" aria-label="Your week" testID="mood-week">
      <Text variant="caption" color="textSecondary">
        Your week
      </Text>
      <View style={styles.row}>
        {lastSevenDays(localDate).map((day, index) => {
          const entry = byDate.get(day.date);
          const isToday = day.date === localDate;
          const mood = entry?.emotion ? getMood(entry.emotion) : null;
          const label = mood
            ? `${day.name}: ${mood.label}`
            : entry?.mood
              ? `${day.name}: mood ${entry.mood} out of 5`
              : `${day.name}: no check-in`;

          return (
            <View
              key={day.date}
              style={styles.day}
              accessible
              aria-label={label}
              testID="mood-week-day">
              <Animated.View
                entering={FadeIn.delay(index * 50)
                  .duration(motion.duration.base)
                  .reduceMotion(ReduceMotion.Never)}
                style={[
                  styles.circle,
                  {
                    backgroundColor: mood ? colors.surface : 'transparent',
                    borderColor: isToday ? colors.primary : colors.border,
                    borderWidth: isToday ? 2 : 1,
                  },
                ]}>
                {mood ? (
                  <Text style={styles.emoji}>{mood.emoji}</Text>
                ) : entry?.mood ? (
                  <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                ) : null}
              </Animated.View>
              <Text
                variant="caption"
                style={{
                  color: isToday ? colors.primary : colors.textSecondary,
                  fontSize: 11,
                  letterSpacing: 0,
                }}>
                {day.name.slice(0, 1)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    alignItems: 'center',
    gap: 2,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 10,
  },
});
