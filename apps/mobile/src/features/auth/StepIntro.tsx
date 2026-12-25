import { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing, typography } from '@/theme/tokens';

type StepIntroProps = {
  title: string;
  /** The explanation under the title. */
  children: ReactNode;
  /** Shown in bold on its own line, e.g. the email a code was sent to. */
  highlight?: string;
};

/** Title and explanation at the top of a step, e.g. "Verification" or "Forgot password?". */
export function StepIntro({ title, children, highlight }: StepIntroProps) {
  return (
    <View style={styles.intro}>
      <Text style={typography.display} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.text}>{children}</Text>
      {!!highlight && <Text style={[styles.text, styles.highlight]}>{highlight}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: spacing.xs, paddingTop: 14 },
  text: { ...typography.body, lineHeight: 22, color: colors.textSecondary, marginTop: 8 },
  highlight: { fontFamily: fonts.semibold, color: colors.textPrimary, marginTop: 0 },
});
