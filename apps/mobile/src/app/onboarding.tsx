import { router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { PromptLink } from '@/components/ui/PromptLink';
import { Logo } from '@/components/ui/Logo';
import { Collage, COLLAGE_RATIO } from '@/features/onboarding/Collage';
import { onboardingSlides } from '@/features/onboarding/slides';
import { colors, radius, spacing, typography } from '@/theme/tokens';

// Height of everything except the collage (logo, dots, texts, button, sign-in row and gaps).
const FIXED_CONTENT_HEIGHT = 336;

/**
 * Onboarding (screens ONB-01..03).
 * The user swipes the photo collage. The dots, title and subtitle follow the current slide.
 * "Get started" opens sign-up and "Sign in" opens login.
 */
export default function OnboardingScreen() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = Math.min(screenWidth, 480); // cap width on tablets/web
  const collageWidth = pageWidth - spacing.screen * 2;
  // Full design proportions when there is room; shorter on small phones so the button stays visible.
  const roomForCollage = screenHeight - insets.top - insets.bottom - FIXED_CONTENT_HEIGHT;
  const collageHeight = Math.round(Math.max(200, Math.min(collageWidth * COLLAGE_RATIO, roomForCollage)));

  const [index, setIndex] = useState(0);
  const slide = onboardingSlides[index];

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    if (next !== index && next >= 0 && next < onboardingSlides.length) setIndex(next);
  };

  return (
    // Scrolls only if the content does not fit, e.g. when the user has set very large text.
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      alwaysBounceVertical={false}>
      <View style={{ width: pageWidth }}>
        <View style={styles.logo}>
          <Logo />
        </View>

        <FlatList
          data={onboardingSlides}
          keyExtractor={(s) => s.id}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={styles.carousel}
          renderItem={({ item }) => (
            <View style={{ width: pageWidth, paddingHorizontal: spacing.screen }}>
              <Collage tiles={item.collage} width={collageWidth} height={collageHeight} />
            </View>
          )}
        />

        <View style={styles.dots} accessible accessibilityLabel={`Slide ${index + 1} of ${onboardingSlides.length}`}>
          {onboardingSlides.map((s, i) => (
            <View key={s.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        <View style={styles.footer}>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.subtitle}>{slide.subtitle}</Text>

          <Button title="Get started" onPress={() => router.push('/signup')} />

          <View style={styles.signInRow}>
            <PromptLink prompt="Already have an account?" link="Sign in" onPress={() => router.push('/login')} />
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, alignItems: 'center' },
  logo: { paddingHorizontal: spacing.screen, paddingTop: 14 },
  carousel: { flexGrow: 0, marginTop: 23 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 20 },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.dotInactive },
  dotActive: { backgroundColor: colors.primary },
  footer: { paddingHorizontal: spacing.screen },
  title: { ...typography.display, textAlign: 'center', marginTop: 18 },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: 18,
  },
  signInRow: { marginTop: 17, marginBottom: 16 },
});
