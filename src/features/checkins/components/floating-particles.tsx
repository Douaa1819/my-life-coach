import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useMotionPreference } from '@/design';

import { type ParticleKind } from '../moods';

type FloatingParticlesProps = {
  kind: ParticleKind;
  color: string;
  /** Height of the area the particles float through. */
  height: number;
  count?: number;
};

/** Where each particle starts, as a share of the width, and how it drifts. Fixed, so it is calm. */
const lanes = [0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.92] as const;

const glyphs: Record<ParticleKind, string> = {
  hearts: '♥',
  sparkles: '✦',
  bubbles: '',
  glow: '',
};

/**
 * Small decorative motes that drift upward and fade, a few at a time. They are drawn, not
 * announced: hidden from screen readers, and not drawn at all when the person has reduced
 * motion turned on.
 */
export function FloatingParticles({ kind, color, height, count = 7 }: FloatingParticlesProps) {
  const { reduceMotion } = useMotionPreference();
  if (reduceMotion) return null;

  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      testID="mood-particles"
      style={StyleSheet.absoluteFill}>
      {lanes.slice(0, count).map((lane, index) => (
        <Particle key={index} kind={kind} color={color} lane={lane} index={index} height={height} />
      ))}
    </View>
  );
}

type ParticleProps = {
  kind: ParticleKind;
  color: string;
  lane: number;
  index: number;
  height: number;
};

function Particle({ kind, color, lane, index, height }: ParticleProps) {
  const progress = useSharedValue(0);
  const duration = 3600 + (index % 3) * 900;

  useEffect(() => {
    progress.set(
      withDelay(
        index * 450,
        withRepeat(
          withTiming(1, {
            duration,
            easing: Easing.out(Easing.quad),
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          false,
        ),
      ),
    );
    return () => cancelAnimation(progress);
  }, [duration, index, progress]);

  const style = useAnimatedStyle(() => {
    const t = progress.get();
    return {
      opacity: t < 0.15 ? t / 0.15 : (1 - t) * 0.9,
      transform: [
        { translateY: -t * height * 0.85 },
        { translateX: Math.sin(t * Math.PI * 2 + index) * 8 },
        { scale: 0.6 + t * 0.5 },
      ],
    };
  });

  const size = 10 + (index % 3) * 4;
  const glyph = glyphs[kind];

  return (
    <Animated.View
      style={[styles.particle, { left: `${lane * 100}%`, bottom: 8 }, style]}
      testID="mood-particle">
      {glyph ? (
        <Animated.Text style={{ color, fontSize: size + 6 }}>{glyph}</Animated.Text>
      ) : (
        <View
          style={
            kind === 'bubbles'
              ? {
                  width: size,
                  height: size,
                  borderRadius: size,
                  borderWidth: 2,
                  borderColor: color,
                }
              : { width: size - 2, height: size - 2, borderRadius: size, backgroundColor: color }
          }
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
  },
});
