import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { Product } from '@/features/catalog/catalog';
import { ProductGrid } from '@/features/catalog/ProductGrid';
import { colors, radius, spacing, typography } from '@/theme/tokens';

type MatchesSheetProps = { products: Product[]; onSeeAll: () => void; onClose: () => void };

/** Panel over the camera with the products found (screen VS-03). Its top part can be dragged up and down. */
export function MatchesSheet({ products, onSeeAll, onClose }: MatchesSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const height = screen - insets.top - 37; // fully open: just below the flash and close buttons
  const half = height - screen * 0.384; // how far down it sits when half open

  const [open, setOpen] = useState(false);
  const y = useSharedValue(height);
  const drag = useRef({ page: 0, from: 0, last: 0 });

  useEffect(() => {
    y.set(withTiming(open ? 0 : half, { duration: 250 }));
  }, [open, half, y]);

  const move = ({ nativeEvent }: GestureResponderEvent) => {
    const next = Math.max(0, drag.current.from + nativeEvent.pageY - drag.current.page);
    drag.current.last = next;
    y.set(next);
  };

  const release = () => {
    const { from, last } = drag.current;
    if (last > half + 80) return onClose();
    // A tap (no movement) switches between half and fully open.
    const nextOpen = Math.abs(last - from) < 6 ? !open : last < from ? true : last - from < 60 && open;
    setOpen(nextOpen);
    y.set(withTiming(nextOpen ? 0 : half, { duration: 200 }));
  };

  const position = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <Animated.View style={[styles.sheet, { height }, position]}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={open ? 'Make the list smaller' : 'Make the list bigger'}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => setOpen(!open)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => {
          const from = open ? 0 : half;
          drag.current = { page: nativeEvent.pageY, from, last: from };
        }}
        onResponderMove={move}
        onResponderRelease={release}
        onResponderTerminate={release} // something else took over the touch: settle anyway
        style={styles.top}>
        <View style={styles.grip} />
        <Text style={styles.title}>
          {products.length} Visual {products.length === 1 ? 'match' : 'matches'}
        </Text>
      </View>
      <View style={styles.close}>
        <IconButton
          icon={require('@/assets/images/icons/close.png')}
          label="Close results"
          color={colors.textSecondary}
          onPress={onClose}
        />
      </View>
      <ScrollView
        // While half open, the lower part is off the screen. The extra space lets the end scroll into view.
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg + (open ? 0 : half) }]}
        showsVerticalScrollIndicator={false}>
        {products.length > 0 ? (
          <>
            <ProductGrid products={products} />
            <Button title="Sort and filter matches" variant="outline" onPress={onSeeAll} style={styles.all} />
          </>
        ) : (
          <EmptyState
            title="Nothing looks like this"
            message="Try another photo, with the product large and in good light."
            action={{ title: 'Try another photo', onPress: onClose }}
          />
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.background,
  },
  top: { height: 60, userSelect: 'none' }, // a drag must not select the title in a browser
  grip: { alignSelf: 'center', width: 40, height: 4, marginTop: 12, borderRadius: 2, backgroundColor: colors.border },
  title: {
    ...typography.button,
    lineHeight: 24,
    color: colors.textPrimary,
    marginTop: 9,
    marginLeft: spacing.screen,
    marginRight: 60,
  },
  close: { position: 'absolute', top: 24, right: spacing.screen },
  content: { paddingHorizontal: spacing.screen },
  all: { marginTop: spacing.xl },
});
