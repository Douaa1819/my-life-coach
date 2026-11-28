import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Pebble } from '@/components/brand';
import { Text } from '@/components/ui';
import { fadeTo, motion, radius, springTo, spacing, useMotionPreference, useTheme } from '@/design';

import { type MoodDefinition, NEUTRAL_GRADIENT, moodMessage, moods } from '../moods';
import { FloatingParticles } from './floating-particles';

export const STAGE_HEIGHT = 290;
const PEBBLE_SIZE = 116;
const EMOJI_BUBBLE = 76;
/** Particles drift through the top of the scene only, so they never cross the message. */
const PARTICLE_AREA = 170;

type MoodStageProps = {
  /** The chosen emotion, or null before anything is picked. */
  mood: MoodDefinition | null;
  /** How many times the person has picked this same mood, so the message can rotate. */
  round: number;
};

const textEntering = FadeIn.duration(motion.duration.base).reduceMotion(ReduceMotion.Never);

/**
 * The little emotional scene: a soft backdrop that melts from one mood's colours into the
 * next, Pebble reacting, the chosen emoji popping into a bubble beside Pebble, drifting
 * particles, and a warm message. Everything decorative is hidden from screen readers; the
 * label and message are announced politely.
 */
export function MoodStage({ mood, round }: MoodStageProps) {
  const { scheme, colors } = useTheme();

  return (
    <View style={[styles.stage, { backgroundColor: colors.surfaceMuted }]} testID="mood-stage">
      <View style={StyleSheet.absoluteFill} aria-hidden>
        <GradientLayer pair={NEUTRAL_GRADIENT[scheme]} active={mood === null} />
        {moods.map((entry) => (
          <GradientLayer
            key={entry.key}
            pair={entry.gradient[scheme]}
            active={mood?.key === entry.key}
          />
        ))}
      </View>

      {mood && (
        <View style={styles.particleArea} pointerEvents="none">
          <FloatingParticles
            key={mood.key}
            kind={mood.particles}
            color={mood.accent[scheme]}
            height={PARTICLE_AREA}
          />
        </View>
      )}

      <View style={styles.content}>
        <View style={styles.pebbleRow} aria-hidden>
          <Pebble
            size={PEBBLE_SIZE}
            mood={mood?.pebble ?? 'idle'}
            spark={mood?.key === 'thrilled'}
            smile={mood !== null && mood.valence >= 4}
          />
          {mood && <EmojiBubble key={mood.key} mood={mood} />}
        </View>

        <View
          style={styles.copy}
          accessibilityLiveRegion="polite"
          aria-live="polite"
          testID="mood-message">
          {mood ? (
            <>
              <Text variant="headline" style={[styles.center, { color: mood.accent[scheme] }]}>
                {mood.label}
              </Text>
              <Animated.Text
                key={`${mood.key}-${round}`}
                entering={textEntering}
                style={[styles.message, { color: colors.text }]}>
                {moodMessage(mood, round)}
              </Animated.Text>
            </>
          ) : (
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              How are you feeling right now? Tap the face that fits best.
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

/** One soft backdrop. All of them sit stacked; the chosen one fades in over the others. */
function GradientLayer({ pair, active }: { pair: readonly [string, string]; active: boolean }) {
  const id = useId().replace(/:/g, '');
  const opacity = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    opacity.set(fadeTo(active ? 1 : 0, 'slow'));
  }, [active, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} testID="mood-gradient">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pair[0]} />
            <Stop offset="1" stopColor={pair[1]} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * The chosen emoji in a glowing bubble. It pops in with a little spring and wiggle, a ring
 * of light pulses out once, and it then floats gently. Under reduced motion it simply appears.
 */
function EmojiBubble({ mood }: { mood: MoodDefinition }) {
  const { scheme, colors } = useTheme();
  const { reduceMotion } = useMotionPreference();
  const scale = useSharedValue(reduceMotion ? 1 : 0.35);
  const tilt = useSharedValue(reduceMotion ? 0 : -16);
  const glow = useSharedValue(0);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    scale.set(springTo(1, 'playful'));
    tilt.set(
      withSequence(
        withTiming(12, { duration: 140, reduceMotion: ReduceMotion.System }),
        withTiming(-6, { duration: 130, reduceMotion: ReduceMotion.System }),
        springTo(0, 'default'),
      ),
    );
    glow.set(
      withSequence(
        withTiming(1, { duration: 0, reduceMotion: ReduceMotion.System }),
        withTiming(0, {
          duration: 900,
          easing: Easing.out(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }),
      ),
    );
    float.set(
      withDelay(
        700,
        withRepeat(
          withTiming(1, {
            duration: 1800,
            easing: Easing.inOut(Easing.sin),
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          true,
        ),
      ),
    );
    return () => {
      cancelAnimation(float);
    };
  }, [reduceMotion, scale, tilt, glow, float]);

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: float.get() * -4 },
      { scale: scale.get() },
      { rotate: `${tilt.get()}deg` },
    ],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: glow.get() * 0.6,
    transform: [{ scale: 1 + (1 - glow.get()) * 0.8 }],
  }));

  return (
    <Animated.View style={[styles.bubbleWrap, bubbleStyle]} testID="mood-emoji-bubble">
      <Animated.View
        style={[styles.ring, { borderColor: mood.accent[scheme] }, ringStyle]}
        testID="mood-glow"
      />
      <View
        style={[
          styles.bubble,
          { backgroundColor: colors.surface, borderColor: mood.accent[scheme] },
        ]}>
        <Text style={styles.bigEmoji}>{mood.emoji}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    height: STAGE_HEIGHT,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  particleArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: PARTICLE_AREA,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  pebbleRow: {
    alignItems: 'center',
    justifyContent: 'center',
    height: PEBBLE_SIZE + 24,
    width: PEBBLE_SIZE + EMOJI_BUBBLE,
    alignSelf: 'center',
  },
  copy: {
    alignItems: 'center',
    gap: spacing.xxs,
    minHeight: 84,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
  },
  message: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  bubbleWrap: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: EMOJI_BUBBLE,
    height: EMOJI_BUBBLE,
  },
  ring: {
    position: 'absolute',
    width: EMOJI_BUBBLE,
    height: EMOJI_BUBBLE,
    borderRadius: EMOJI_BUBBLE,
    borderWidth: 4,
  },
  bubble: {
    width: EMOJI_BUBBLE,
    height: EMOJI_BUBBLE,
    borderRadius: EMOJI_BUBBLE,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5B4BC4',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  bigEmoji: {
    fontSize: 42,
    lineHeight: 52,
    textAlign: 'center',
  },
});
