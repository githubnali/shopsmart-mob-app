import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, typography } from '@/theme/tokens';

type AddressTextProps = {
  /** "Work 💼" */
  title: string;
  lines: string;
  /** Draws a border around it. */
  card?: boolean;
};

/** Name and lines of an address. */
export function AddressText({ title, lines, card }: AddressTextProps) {
  return (
    <View style={card && styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.lines}>{lines}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 84,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  title: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  lines: { ...typography.caption, lineHeight: 18, color: colors.textMuted, marginTop: 1 },
});
