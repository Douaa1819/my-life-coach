import { type ReactNode, useEffect, useId } from 'react';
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

import {
  type IdleMotion,
  type MoodDefinition,
  type ParticleKind,
  NEUTRAL_GRADIENT,
  moodMessage,
  moods,
} from '../moods';
import { FloatingParticles } from './floating-particles';

export const STAGE_HEIGHT = 300;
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
 * next, Pebble reacting (and breathing slowly for calm and overwhelmed), the chosen emoji
 * popping into a bubble with its own resting motion, a one-time burst, drifting particles, and
 * a warm message. Everything decorative is hidden from screen readers; the label and message
 * are announced politely.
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
          <BreathingBox active={Boolean(mood?.breathingHint)} key={`pebble-${mood?.key ?? 'none'}`}>
            <Pebble
              size={PEBBLE_SIZE}
              mood={mood?.pebble ?? 'idle'}
              spark={mood?.key === 'thrilled'}
              smile={mood !== null && mood.valence >= 4}
            />
          </BreathingBox>
          {mood && <EmojiBubble key={`bubble-${mood.key}`} mood={mood} />}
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
              {mood.breathingHint && (
                <Text variant="caption" style={[styles.center, { color: colors.textSecondary }]}>
                  {mood.breathingHint}
                </Text>
              )}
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

/** Pebble grows and settles slowly: a gentle breathing cue. Still when motion is reduced. */
function BreathingBox({ active, children }: { active: boolean; children: ReactNode }) {
  const { reduceMotion } = useMotionPreference();
  const breath = useSharedValue(0);

  useEffect(() => {
    if (!active || reduceMotion) {
      breath.set(0);
      return;
    }
    breath.set(
      withRepeat(
        withTiming(1, {
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(breath);
  }, [active, reduceMotion, breath]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + breath.get() * 0.06 }] }));

  return (
    <Animated.View style={style} testID={active ? 'pebble-breathing' : undefined}>
      {children}
    </Animated.View>
  );
}

/** How long one resting cycle takes, by character. */
const idleCycle: Record<IdleMotion, number> = {
  heartbeat: 1800,
  bounce: 1500,
  sway: 2800,
  breathe: 4500,
  float: 2600,
  droop: 3800,
  settle: 4200,
};

/**
 * The chosen emoji in a glowing bubble. It pops in with a little spring and wiggle, a ring
 * of light pulses out once, a small burst of hearts, sparkles or bubbles flies off, and it
 * then rests with a motion that suits the mood. Under reduced motion it simply appears.
 */
function EmojiBubble({ mood }: { mood: MoodDefinition }) {
  const { scheme, colors } = useTheme();
  const { reduceMotion } = useMotionPreference();
  const scale = useSharedValue(reduceMotion ? 1 : 0.35);
  const tilt = useSharedValue(reduceMotion ? 0 : -16);
  const glow = useSharedValue(0);
  const phase = useSharedValue(0);
  const kind = mood.idle;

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
    phase.set(
      withDelay(
        700,
        withRepeat(
          withTiming(1, {
            duration: idleCycle[kind],
            easing: Easing.linear,
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          false,
        ),
      ),
    );
    return () => {
      cancelAnimation(phase);
    };
  }, [reduceMotion, scale, tilt, glow, phase, kind]);

  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }, { rotate: `${tilt.get()}deg` }],
  }));

  const restStyle = useAnimatedStyle(() => {
    const t = phase.get();
    const wave = Math.sin(t * Math.PI * 2);
    const slow = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    switch (kind) {
      case 'heartbeat': {
        const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4)), 2) * (1 - t * 0.35);
        return { transform: [{ scale: 1 + beat * 0.09 }] };
      }
      case 'bounce':
        return {
          transform: [
            { translateY: -Math.abs(wave) * 9 },
            { scaleY: 1 - (1 - Math.abs(wave)) * 0.04 },
          ],
        };
      case 'sway':
        return { transform: [{ rotate: `${wave * 7}deg` }] };
      case 'breathe':
        return { transform: [{ scale: 1 + slow * 0.07 }] };
      case 'float':
        return { transform: [{ translateY: wave * -3 }] };
      case 'droop':
        return { transform: [{ translateY: slow * 4 }, { rotate: `${slow * -5}deg` }] };
      case 'settle': {
        const shake = t < 0.2 ? Math.sin(t * 90) * 3.5 * (1 - t / 0.2) : 0;
        return { transform: [{ rotate: `${shake}deg` }] };
      }
    }
  });

  const ringStyle = useAnimatedStyle(() => ({
    opacity: glow.get() * 0.6,
    transform: [{ scale: 1 + (1 - glow.get()) * 0.8 }],
  }));

  return (
    <Animated.View style={[styles.bubbleWrap, popStyle]} testID="mood-emoji-bubble">
      <Animated.View
        style={[styles.ring, { borderColor: mood.accent[scheme] }, ringStyle]}
        testID="mood-glow"
      />
      <SelectionBurst kind={mood.particles} color={mood.accent[scheme]} />
      <Animated.View style={restStyle}>
        <View
          style={[
            styles.bubble,
            { backgroundColor: colors.surface, borderColor: mood.accent[scheme] },
          ]}>
          <Text style={styles.bigEmoji}>{mood.emoji}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const BURST_PIECES = 7;

/** A single outward burst when a face is chosen. Not drawn at all under reduced motion. */
function SelectionBurst({ kind, color }: { kind: ParticleKind; color: string }) {
  const { reduceMotion } = useMotionPreference();
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={styles.burst} testID="mood-burst" aria-hidden>
      {Array.from({ length: BURST_PIECES }, (_, index) => (
        <BurstPiece key={index} index={index} kind={kind} color={color} />
      ))}
    </View>
  );
}

const burstGlyph: Record<ParticleKind, string> = {
  hearts: '♥',
  sparkles: '✦',
  bubbles: '',
  glow: '',
};

function BurstPiece({ index, kind, color }: { index: number; kind: ParticleKind; color: string }) {
  const progress = useSharedValue(0);
  const angle = (index / BURST_PIECES) * Math.PI * 2 - Math.PI / 2;
  const distance = 46 + (index % 3) * 8;

  useEffect(() => {
    progress.set(
      withDelay(
        120,
        withTiming(1, {
          duration: 800,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        }),
      ),
    );
  }, [progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.get() === 0 ? 0 : 1 - progress.get(),
    transform: [
      { translateX: Math.cos(angle) * distance * progress.get() },
      { translateY: Math.sin(angle) * distance * progress.get() },
      { scale: 0.5 + progress.get() * 0.7 },
    ],
  }));

  const glyph = burstGlyph[kind];
  return (
    <Animated.View style={[styles.burstPiece, style]}>
      {glyph ? (
        <Text style={{ color, fontSize: 16 }}>{glyph}</Text>
      ) : (
        <View
          style={
            kind === 'bubbles'
              ? { width: 9, height: 9, borderRadius: 9, borderWidth: 2, borderColor: color }
              : { width: 7, height: 7, borderRadius: 7, backgroundColor: color }
          }
        />
      )}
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
    minHeight: 96,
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
  burst: {
    position: 'absolute',
    left: EMOJI_BUBBLE / 2,
    top: EMOJI_BUBBLE / 2,
    width: 0,
    height: 0,
  },
  burstPiece: {
    position: 'absolute',
    left: -8,
    top: -8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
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
