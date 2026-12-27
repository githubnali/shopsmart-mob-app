import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderIcons } from '@/components/HeaderIcons';
import { Logo } from '@/components/ui/Logo';
import { useUser } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/catalog';
import { BrandCard } from '@/features/home/BrandCard';
import { CategoryRow } from '@/features/home/CategoryRow';
import { homeBrands } from '@/features/home/homeData';
import { PromoBanner } from '@/features/home/PromoBanner';
import { Section } from '@/features/home/Section';
import { TrendingCard } from '@/features/home/TrendingCard';
import { colors, spacing, typography } from '@/theme/tokens';

/** Home (screen HOME-01). The logo row stays put while the rest scrolls. */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const firstName = useUser().fullName.split(/\s+/)[0];
  const { getProducts, getTrending } = useCatalog();
  const openTrending = () => router.push('/trending');

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.logo}>
          <Logo height={20.7} />
        </View>
        <HeaderIcons />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.greeting}>
          <Text style={styles.welcome}>Welcome {firstName} 👋,</Text>
          <Text style={styles.question} accessibilityRole="header">
            What are you looking for?
          </Text>
        </View>

        <CategoryRow />
        <PromoBanner onPress={openTrending} />

        <Section title="Trending now" subtitle="See what’s trending" gap={12} onSeeMore={openTrending}>
          {getTrending().slice(0, 5).map((product) => (
            <TrendingCard key={product.id} product={product} style={styles.trendingCard} />
          ))}
        </Section>

        <Section
          title="Brands"
          subtitle="Brands you may like"
          gap={spacing.lg}
          onSeeMore={() => router.push('/brands')}>
          {homeBrands.map(({ tag, background }) => (
            <BrandCard key={tag} tag={tag} products={getProducts(tag)} background={background} />
          ))}
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
    paddingBottom: spacing.sm,
  },
  logo: { flex: 1 },
  content: { paddingBottom: spacing.screen },
  greeting: { paddingHorizontal: spacing.screen, paddingTop: 17 },
  welcome: { ...typography.body, color: colors.textSecondary },
  question: { ...typography.h1, marginTop: 5 },
  trendingCard: { width: 142 },
});
