import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, spacing, typography } from '@/theme/tokens';

type SectionProps = { title: string; subtitle: string; gap: number; onSeeMore: () => void; children: ReactNode };

/** Heading with "See more", above a row of cards that scrolls sideways. */
export function Section({ title, subtitle, gap, onSeeMore, children }: SectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel={`See more: ${title}`} hitSlop={12} onPress={onSeeMore}>
          <Text style={styles.seeMore}>See more</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, { gap }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 21 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: spacing.screen, marginBottom: 13 },
  titles: { flex: 1 },
  title: { ...typography.h2, fontFamily: fonts.bold },
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: 3 },
  seeMore: { ...typography.body, fontFamily: fonts.semibold, color: colors.link },
  row: { paddingHorizontal: spacing.screen },
});
