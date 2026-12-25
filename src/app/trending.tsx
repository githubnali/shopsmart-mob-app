import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { trending } from '@/features/home/homeData';
import { openComingSoon } from '@/features/home/openComingSoon';
import { TrendingCard } from '@/features/home/TrendingCard';
import { colors, spacing } from '@/theme/tokens';

const COLUMN_GAP = 19;

/** All trending items in two columns (screen HOME-02). */
export default function TrendingScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title="Trending"
        right={
          <IconButton
            icon={require('@/assets/images/icons/more.png')}
            label="More options"
            onPress={() => openComingSoon('More options')}
          />
        }
      />
      <FlatList
        data={trending}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={({ item }) => (
          <View style={styles.cell}>
            <TrendingCard item={item} />
          </View>
        )}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.lg }]}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  // Half the gap is on each side of every card, so a lone last card keeps its normal width.
  list: { paddingHorizontal: spacing.screen - COLUMN_GAP / 2, paddingTop: spacing.lg },
  cell: { width: '50%', paddingHorizontal: COLUMN_GAP / 2, paddingBottom: spacing.lg },
});
