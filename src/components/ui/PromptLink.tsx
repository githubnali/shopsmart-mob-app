import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, typography } from '@/theme/tokens';

type PromptLinkProps = {
  prompt: string;
  link: string;
  onPress: () => void;
  size?: 'medium' | 'small';
  disabled?: boolean;
};

/** A question followed by a bold link, e.g. "Already have an account? Sign in". */
export function PromptLink({ prompt, link, onPress, size = 'medium', disabled }: PromptLinkProps) {
  const small = size === 'small'; // small = 14px and left-aligned

  return (
    <View style={[styles.row, small && styles.rowSmall]}>
      <Text style={[styles.prompt, small && styles.textSmall]}>{prompt} </Text>
      <Pressable onPress={onPress} disabled={disabled} accessibilityRole="link" hitSlop={12}>
        <Text style={[styles.link, small && styles.textSmall, disabled && styles.linkDisabled]}>{link}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  rowSmall: { justifyContent: 'flex-start' },
  textSmall: { fontSize: 14, lineHeight: 20 },
  prompt: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  link: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  linkDisabled: { color: colors.textMuted },
});
