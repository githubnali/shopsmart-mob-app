import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { CartGate } from '@/features/cart/CartGate';
import { CartRow } from '@/features/cart/CartRow';
import { type CartLine, removeFromCart, useCart } from '@/features/cart/cart';
import { AddressGate } from '@/features/checkout/AddressGate';
import { addressLines, addressTitle, useAddresses } from '@/features/checkout/addresses';
import { AddressText } from '@/features/checkout/AddressText';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Cart with the bill (screen CART-01). */
export default function CartScreen() {
  return (
    <CartGate title="Your cart">
      <AddressGate title="Your cart">
        <CartDetails />
      </AddressGate>
    </CartGate>
  );
}

function CartDetails() {
  const insets = useSafeAreaInsets();
  const { lines, coupon, bill, canOrder } = useCart();
  const { selected: address } = useAddresses();
  const [toRemove, setToRemove] = useState<CartLine | null>(null);

  const remove = async () => {
    setToRemove(null);
    if (!toRemove) return;
    try {
      await removeFromCart(toRemove.id);
    } catch (problem) {
      showToast({ title: 'Not removed', message: messageOf(problem), tone: 'error' });
    }
  };

  const chooseAddress = () => router.push('/checkout/address');

  // The dialog stays outside the list below, because removing the last item replaces the list.
  const dialog = (
    <ConfirmDialog
      visible={!!toRemove}
      title="Remove item?"
      message={toRemove ? `${toRemove.title} will be removed from your cart.` : ''}
      confirmLabel="Remove"
      onConfirm={remove}
      onCancel={() => setToRemove(null)}
    />
  );

  if (lines.length === 0) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
        <ScreenHeader title="Your cart" />
        <EmptyState
          title="Your cart is empty"
          message="Products you add will show up here."
          action={{ title: 'Start shopping', onPress: () => router.dismissTo('/home') }}
        />
        {dialog}
      </View>
    );
  }

  return (
    <FormScreen
      divider
      header={<ScreenHeader title="Your cart" />}
      footer={
        <View style={styles.footer}>
          {!canOrder && (
            <Text style={styles.blocked} accessibilityLiveRegion="polite">
              We do not have enough of everything. Please change the items marked in red.
            </Text>
          )}
          <Button
            title="Place order"
            disabled={!canOrder}
            onPress={() => (address ? router.push('/checkout/payment') : chooseAddress())}
          />
        </View>
      }>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={address ? `Deliver to ${address.label}. Change address` : 'Choose a delivery address'}
        onPress={chooseAddress}
        style={({ pressed }) => [styles.address, pressed && styles.pressed]}>
        <AddressText
          card
          title={address ? addressTitle(address) : 'Choose a delivery address'}
          lines={address ? addressLines(address) : 'We need to know where to send your order.'}
        />
      </Pressable>

      <Text style={styles.heading} accessibilityRole="header">
        Items
      </Text>
      <View style={styles.items}>
        {lines.map((line) => (
          <CartRow key={line.id} line={line} onRemove={() => setToRemove(line)} />
        ))}
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        Offers
      </Text>
      {coupon ? (
        <View style={styles.offer}>
          <Image source={require('@/assets/images/checkout/offer.png')} style={styles.badge} />
          <View style={styles.offerText}>
            <Text style={styles.code}>{coupon.code}</Text>
            <Text style={styles.saved}>
              You have <Text style={styles.savedAmount}>saved {money(bill.discount)}</Text>
            </Text>
          </View>
          <View style={styles.offerRight}>
            <View style={styles.applied}>
              <Text style={styles.appliedText}>Applied</Text>
              <Image
                source={require('@/assets/images/icons/check.png')}
                style={styles.appliedIcon}
                tintColor={colors.success}
              />
            </View>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push('/offers')}>
              <Text style={styles.viewAll}>View all</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push('/offers')} style={styles.seeOffers}>
          <Text style={styles.viewAll}>See offers and enter a code</Text>
        </Pressable>
      )}

      <View style={styles.bill}>
        <BillRow label="Item total" value={money(bill.itemTotal)} />
        <BillRow label="Shipping charges" value={`+ ${money(bill.shipping)}`} />
        {bill.discount > 0 && <BillRow label="Discount" value={`- ${money(bill.discount)}`} />}
        <BillRow label="Taxes" value={`+ ${money(bill.taxes)}`} />
        <BillRow label="To pay" value={money(bill.toPay)} total />
      </View>
      {dialog}
    </FormScreen>
  );
}

function BillRow({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return (
    <View style={styles.billRow}>
      <Text style={styles.billText}>{label}</Text>
      <Text style={[styles.billText, total && styles.total]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  pressed: { opacity: 0.7 },
  footer: { gap: 9 },
  blocked: { ...typography.body, color: colors.danger, textAlign: 'center' },
  address: { marginTop: spacing.lg },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 21 },
  items: { gap: 16, marginTop: 13 },

  offer: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10, marginLeft: -3 },
  badge: { width: 52, height: 52 },
  offerText: { flex: 1, gap: 4 },
  code: { ...typography.body, fontFamily: fonts.semibold },
  saved: { ...typography.body, color: colors.textMuted },
  savedAmount: { fontFamily: fonts.semibold, color: colors.textPrimary },
  offerRight: { alignItems: 'flex-end' },
  applied: { flexDirection: 'row', alignItems: 'center' },
  appliedText: { ...typography.caption, lineHeight: 20, color: colors.success },
  appliedIcon: { width: 14, height: 14, marginLeft: 3 },
  seeOffers: { marginTop: 10, alignSelf: 'flex-start' },
  viewAll: { ...typography.body, fontFamily: fonts.semibold, color: colors.primary },

  bill: { marginTop: 17, marginHorizontal: -4, paddingHorizontal: 4, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border },
  billRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  billText: { ...typography.body, lineHeight: 22 },
  total: { fontFamily: fonts.bold, fontSize: 16 },
});
