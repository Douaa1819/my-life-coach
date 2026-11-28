import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import { fontFamilies, layout, spacing, springTo, useMotionPreference, useTheme } from '@/design';
import { vibrate } from '@/lib/vibration/vibrate';

import { type MoodDefinition, type MoodKey, moods } from '../moods';
import { MoodStage } from './mood-stage';

type MoodPickerProps = {
  value: MoodKey | null;
  onChange: (mood: MoodKey | null) => void;
};

/**
 * "How is your mood?" as a little experience: the scene above reacts to whichever emoji is
 * tapped, and the eight emoji pop and glow as they are chosen. Choosing is optional; tapping the
 * chosen emoji again clears it. Each choice is a labelled radio button, so it works by
 * screen reader and keyboard, and nothing depends on the animation.
 */
export function MoodPicker({ value, onChange }: MoodPickerProps) {
  const [rounds, setRounds] = useState<Partial<Record<MoodKey, number>>>({});
  const selected = moods.find((mood) => mood.key === value) ?? null;

  function choose(mood: MoodDefinition) {
    if (value === mood.key) {
      onChange(null);
      return;
    }
    vibrate('moodSelected');
    setRounds((current) => ({ ...current, [mood.key]: (current[mood.key] ?? -1) + 1 }));
    onChange(mood.key);
  }

  return (
    <View style={styles.picker} testID="mood-picker">
      <Text variant="label">How is your mood?</Text>
      <MoodStage mood={selected} round={selected ? (rounds[selected.key] ?? 0) : 0} />
      <View style={styles.grid} role="radiogroup" aria-label="How is your mood?">
        {moods.map((mood) => (
          <MoodButton
            key={mood.key}
            mood={mood}
            selected={mood.key === value}
            onPress={() => choose(mood)}
          />
        ))}
      </View>
      <Text variant="caption" color="textSecondary">
        {value
          ? 'Tap the same face again if you would rather not say.'
          : 'Optional. Pick the one closest to how you feel.'}
      </Text>
    </View>
  );
}

type MoodButtonProps = { mood: MoodDefinition; selected: boolean; onPress: () => void };

function MoodButton({ mood, selected, onPress }: MoodButtonProps) {
  const { scheme, colors } = useTheme();
  const { reduceMotion } = useMotionPreference();
  const scale = useSharedValue(1);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  function handlePress() {
    if (!reduceMotion) {
      // A soft pop: squeeze, then spring up to the chosen size.
      scale.set(withSequence(springTo(0.84, 'press'), springTo(selected ? 1 : 1.14, 'playful')));
    }
    onPress();
  }

  const accent = mood.accent[scheme];

  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-label={mood.label}
      onPress={handlePress}
      style={styles.cell}>
      <Animated.View style={[styles.face, animated]}>
        <View
          style={[
            styles.circle,
            {
              backgroundColor: selected ? mood.gradient[scheme][0] : colors.surface,
              borderColor: selected ? accent : colors.border,
            },
            selected && styles.circleSelected,
            selected && { shadowColor: accent },
          ]}>
          <Text style={styles.emoji}>{mood.emoji}</Text>
        </View>
      </Animated.View>
      <Text
        variant="caption"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{
          color: selected ? accent : colors.textSecondary,
          fontFamily: selected ? fontFamilies.medium : fontFamilies.regular,
          fontSize: 11,
          letterSpacing: 0,
        }}>
        {mood.label}
      </Text>
    </Pressable>
  );
}

const CIRCLE = 60;

const styles = StyleSheet.create({
  picker: {
    gap: spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.sm,
    // A little wider than the column so the longest label, "Overwhelmed", fits whole.
    marginHorizontal: -spacing.xs,
  },
  cell: {
    width: '25%',
    minHeight: layout.minTouchTarget + CIRCLE - 24,
    alignItems: 'center',
    gap: spacing.xxs,
  },
  face: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleSelected: {
    borderWidth: 3,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  emoji: {
    fontSize: 30,
    lineHeight: 38,
    textAlign: 'center',
  },
});
