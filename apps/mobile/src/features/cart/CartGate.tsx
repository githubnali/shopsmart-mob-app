import { type Href, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { loadCart, useCartState } from '@/features/cart/cart';
import { colors } from '@/theme/tokens';

type CartGateProps = { title: string; fallback?: Href; children: ReactNode };

/** Shows a page once the cart is there, and gets the newest prices and stock each time the page opens. */
export function CartGate({ title, fallback, children }: CartGateProps) {
  const { cart, problem } = useCartState();

  useFocusEffect(
    useCallback(() => {
      void loadCart();
    }, []),
  );

  if (cart) return children;
  return (
    <FormScreen header={<ScreenHeader title={title} fallback={fallback} />}>
      {problem ? (
        <EmptyState
          title="Your cart did not open"
          message={problem}
          action={{ title: 'Try again', onPress: () => void loadCart() }}
        />
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.primary} />
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center' },
});
