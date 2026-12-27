import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuSheet } from '@/components/MenuSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { useCatalog } from '@/features/catalog/catalog';
import { TrendingCard } from '@/features/home/TrendingCard';
import { colors, spacing } from '@/theme/tokens';

const COLUMN_GAP = 19;

/** All trending items in two columns (screen HOME-02). */
export default function TrendingScreen() {
  const insets = useSafeAreaInsets();
  const { getTrending } = useCatalog();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title="Trending"
        right={
          <IconButton
            icon={require('@/assets/images/icons/more.png')}
            label="More options"
            onPress={() => setMenuOpen(true)}
          />
        }
      />
      <FlatList
        data={getTrending()}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <TrendingCard product={item} />
          </View>
        )}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.lg }]}
        showsVerticalScrollIndicator={false}
      />
      {menuOpen && (
        <MenuSheet
          onClose={() => setMenuOpen(false)}
          items={[
            {
              icon: require('@/assets/images/icons/search.png'),
              title: 'Search products',
              onPress: () => router.push('/search'),
            },
            {
              icon: require('@/assets/images/icons/grid.png'),
              title: 'All categories',
              onPress: () => router.push('/categories'),
            },
            {
              icon: require('@/assets/images/icons/heart.png'),
              title: 'Wishlist',
              onPress: () => router.push('/wishlist'),
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  // Half the gap is on each side of every card, so a lone last card keeps its normal width.
  list: { paddingHorizontal: spacing.screen - COLUMN_GAP / 2, paddingTop: spacing.lg },
  cell: { width: '50%', paddingHorizontal: COLUMN_GAP / 2, paddingBottom: spacing.lg },
});
