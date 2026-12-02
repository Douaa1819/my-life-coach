import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { radius, spacing, useTheme } from '@/design';

import { type PasswordCheck } from '../password-checks';

/** Live "what is still missing" list. Colour is never the only cue: each row says done or not yet. */
export function PasswordChecklist({ checks }: { checks: readonly PasswordCheck[] }) {
  const { colors } = useTheme();

  return (
    <View style={styles.list} accessibilityLiveRegion="polite">
      {checks.map((check) => (
        <View
          key={check.key}
          style={styles.row}
          accessible
          aria-label={`${check.label}: ${check.passed ? 'done' : 'not yet'}`}>
          <View
            style={[
              styles.mark,
              check.passed
                ? { backgroundColor: colors.successCheck, borderColor: colors.successCheck }
                : { backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong },
            ]}>
            {check.passed && <Icon name="check" size={12} color={colors.surface} />}
          </View>
          <Text
            variant="bodySmall"
            style={{ color: check.passed ? colors.successText : colors.textSecondary }}>
            {check.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.xxs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 28,
  },
  mark: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
