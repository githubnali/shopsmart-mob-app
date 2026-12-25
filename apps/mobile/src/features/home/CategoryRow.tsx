import { Image } from 'expo-image';
import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { categories } from '@/features/home/homeData';
import { colors, radius, spacing, typography } from '@/theme/tokens';

/** The round category pictures on Home and Search, ending with "More". `coral` colours that last circle. */
export function CategoryRow({ coral }: { coral?: boolean }) {
  return (
    <View style={styles.row}>
      {categories.map((category) => (
        <CategoryButton
          key={category.id}
          name={category.name}
          onPress={() => router.push({ pathname: '/listing/[tag]', params: { tag: category.id } })}>
          <Image source={category.image} style={styles.fill} />
        </CategoryButton>
      ))}
      <CategoryButton name="More" label="More categories" onPress={() => router.push('/categories')}>
        <View style={[styles.fill, styles.moreCircle, coral && styles.coral]}>
          <Image
            source={require('@/assets/images/icons/more.png')}
            style={styles.more}
            tintColor={coral ? colors.onPrimary : colors.primary}
          />
        </View>
      </CategoryButton>
    </View>
  );
}

type CategoryButtonProps = {
  name: string;
  /** For screen readers, when `name` alone is unclear. */
  label?: string;
  onPress: () => void;
  children: ReactNode;
};

function CategoryButton({ name, label = name, onPress, children }: CategoryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.category, pressed && styles.pressed]}>
      <View style={styles.circle}>{children}</View>
      <View style={styles.label}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {name}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: spacing.screen, marginTop: 20 },
  category: { flex: 1, alignItems: 'center' },
  pressed: { opacity: 0.85 },
  circle: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.neutralBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: { width: '100%', height: '100%' },
  moreCircle: { alignItems: 'center', justifyContent: 'center' },
  coral: { backgroundColor: colors.coral },
  more: { width: 24, height: 24 },
  // The label may use the gap beside its circle, so "Gadgets" is not cut short on small phones.
  label: { alignSelf: 'stretch', marginTop: 5, marginHorizontal: -6 },
  name: { ...typography.caption, textAlign: 'center' },
});
