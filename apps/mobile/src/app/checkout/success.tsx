import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { useCatalog } from '@/features/catalog/catalog';
import { ProductGrid } from '@/features/catalog/ProductGrid';
import { ItemCard } from '@/features/orders/ItemCard';
import { useOrders } from '@/features/orders/orders';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Thank-you page after ordering (screen ORD-OK). */
export default function SuccessScreen() {
  const insets = useSafeAreaInsets();
  const { number } = useLocalSearchParams<{ number: string }>();
  const { getProduct, getSimilar } = useCatalog();
  const orders = useOrders().filter((order) => order.number === number);
  const first = getProduct(orders[0]?.productId ?? '');
  const similar = first
    ? getSimilar(first, 6)
        .filter((product) => !orders.some((order) => order.productId === product.id))
        .slice(0, 4)
    : [];

  // Opened without an order, e.g. after reloading the page.
  if (orders.length === 0) return <Redirect href="/home" />;

  // One product opens its own tracking page. Several are listed on Orders.
  const track = () =>
    orders.length === 1
      ? router.push({ pathname: '/order/[id]', params: { id: orders[0].id } })
      : router.dismissTo('/orders');

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + spacing.lg }}
      showsVerticalScrollIndicator={false}>
      <Image source={require('@/assets/images/checkout/success.png')} style={styles.check} tintColor={colors.success} />
      <Text style={styles.title} accessibilityRole="header">
        Thank you for shopping with us
      </Text>
      <Text style={styles.text}>Your order has been successfully placed.</Text>
      <Text style={styles.pay}>
        {orders[0].paidOnline
          ? `You paid ${money(orders[0].parcel.toPay)} online.`
          : `Please pay ${money(orders[0].parcel.toPay)} in cash when it arrives.`}
      </Text>

      <View style={styles.items}>
        {orders.map((order) => (
          <ItemCard key={order.id} order={order} />
        ))}
      </View>

      <Button title={orders.length > 1 ? 'Track orders' : 'Track order'} onPress={track} style={styles.track} />
      <Button title="Continue shopping" variant="outline" onPress={() => router.dismissTo('/home')} />

      {similar.length > 0 && (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            Similar items
          </Text>
          <ProductGrid products={similar} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: spacing.screen,
    backgroundColor: colors.background,
  },
  check: { width: 60, height: 60, alignSelf: 'center' },
  title: { ...typography.display, textAlign: 'center', alignSelf: 'center', maxWidth: 260, marginTop: 30 },
  text: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: 14 },
  pay: { ...typography.body, fontFamily: fonts.semibold, textAlign: 'center', marginTop: 4 },
  items: { gap: spacing.md, marginTop: 13 },
  track: { marginTop: 23, marginBottom: 8 },
  heading: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.textPrimary, marginTop: 14, marginBottom: 14 },
});
