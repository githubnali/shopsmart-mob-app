import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, fonts, radius, spacing } from '@/theme/tokens';

const DESIGN_WIDTH = 375;

/** "Get 50% off" banner on Home. It shrinks as a whole on small phones, so text never covers the picture. */
export function PromoBanner({ onPress }: { onPress: () => void }) {
  const { width } = useWindowDimensions();
  const scale = Math.min(1, (width || DESIGN_WIDTH) / DESIGN_WIDTH);
  const text = [styles.text, { fontSize: 18 * scale, lineHeight: 26 * scale }];

  return (
    <View style={[styles.banner, { height: 170 * scale }]}>
      <Image
        source={require('@/assets/images/home/banner.png')}
        style={[styles.picture, { width: 167 * scale }]}
        contentPosition="right"
      />
      <View style={{ paddingLeft: spacing.screen * scale, paddingTop: 20 * scale }}>
        <Text style={text} maxFontSizeMultiplier={1}>
          <Text style={styles.bold}>Get 50%</Text> off on{'\n'}your first purchase{'\n'}with Shopsmart.
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={onPress}
          style={({ pressed }) => [
            styles.button,
            { width: 99 * scale, height: 38 * scale, marginTop: 15 * scale },
            pressed && styles.pressed,
          ]}>
          <Text style={[styles.buttonText, { fontSize: 14 * scale }]} maxFontSizeMultiplier={1}>
            Shop now
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: spacing.screen,
    marginTop: 22,
    borderRadius: radius.md,
    backgroundColor: colors.promoBg,
    overflow: 'hidden',
  },
  picture: { position: 'absolute', right: 0, top: 0, bottom: 0 },
  text: { fontFamily: fonts.regular, color: colors.textPrimary },
  bold: { fontFamily: fonts.bold },
  button: { borderRadius: radius.lg, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: fonts.semibold, color: colors.onPrimary },
  pressed: { opacity: 0.85 },
});
