import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApiProblem, messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { RadioCard } from '@/components/ui/RadioCard';
import { loadCart, useCart } from '@/features/cart/cart';
import { CartGate } from '@/features/cart/CartGate';
import { AddressGate } from '@/features/checkout/AddressGate';
import { useAddresses } from '@/features/checkout/addresses';
import { newOrderKey, placeOrder } from '@/features/orders/orders';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/**
 * Choose how to pay (screen PAY-01). Only cash on delivery works for now. The others need an account with a
 * payment company, so they are shown but cannot be picked.
 */
export default function PaymentScreen() {
  return (
    <CartGate title="Payment" fallback="/cart">
      <AddressGate title="Payment" fallback="/cart">
        <Payment />
      </AddressGate>
    </CartGate>
  );
}

function Payment() {
  const { lines, bill, canOrder } = useCart();
  const { selected: address } = useAddresses();
  const [ordering, setOrdering] = useState(false);
  const [problem, setProblem] = useState('');
  const started = useRef(false); // stops a quick double tap
  // The same for every try on this page. When only the answer got lost, trying again finds the first order.
  const [orderKey] = useState(newOrderKey);

  const order = async () => {
    if (started.current || !address) return;
    started.current = true;
    setOrdering(true);
    setProblem('');
    try {
      const number = await placeOrder(orderKey, address.id, bill.toPay);
      // Back to the main screens first, so "back" from the thank-you page cannot return to payment.
      if (router.canDismiss()) router.dismissAll();
      router.push({ pathname: '/checkout/success', params: { number } });
    } catch (error) {
      setProblem(messageOf(error));
      // The server refused, for example because a price changed. Without an answer the cart stays as it was.
      if (error instanceof ApiProblem && error.code !== 'OFFLINE') await loadCart();
      started.current = false;
      setOrdering(false);
    }
  };

  const message =
    problem ||
    (lines.length > 0 && !canOrder && 'Something in your cart has sold out. Please go back to your cart.') ||
    (!address && 'Please go back and choose a delivery address.');

  return (
    <FormScreen
      divider
      header={<ScreenHeader title="Payment" fallback="/cart" />}
      footer={
        <View style={styles.footer}>
          {message ? (
            <Text style={[styles.total, styles.error]} accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : (
            <Text style={styles.total}>
              {lines.length} {lines.length === 1 ? 'item' : 'items'} bill total{' '}
              <Text style={styles.amount}>{money(bill.toPay)}</Text>
            </Text>
          )}
          <Button title="Place order" onPress={order} disabled={!canOrder || !address} loading={ordering} />
        </View>
      }>
      <Text style={[styles.heading, styles.first]} accessibilityRole="header">
        Pay when it arrives
      </Text>
      <View style={styles.options}>
        <Option
          title="Cash on delivery"
          detail="Give the cash to the courier"
          icon={require('@/assets/images/icons/cash.png')}
          selected
        />
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        Coming soon
      </Text>
      <View style={styles.options}>
        <Option title="Google Pay" icon={require('@/assets/images/checkout/google-pay.png')} logo />
        <Option title="Credit or Debit Card" icon={require('@/assets/images/icons/card.png')} />
        <Option title="Internet banking" icon={require('@/assets/images/icons/bank.png')} />
      </View>
    </FormScreen>
  );
}

type OptionProps = {
  title: string;
  detail?: string;
  icon: ImageProps['source'];
  /** Logos keep their own colours. */
  logo?: boolean;
  /** Only one way to pay is possible, so it is always the picked one. */
  selected?: boolean;
};

function Option({ title, detail, icon, logo, selected = false }: OptionProps) {
  return (
    <RadioCard
      label={[title, detail ?? 'Coming soon'].join(', ')}
      minHeight={68}
      selected={selected}
      disabled={!selected}
      onPress={() => {}}>
      <View style={styles.option}>
        <View style={styles.circle}>
          <Image source={icon} style={logo ? styles.logo : styles.icon} tintColor={logo ? undefined : colors.primary} />
        </View>
        <View style={styles.optionText}>
          <Text style={styles.title}>{title}</Text>
          {!!detail && <Text style={styles.detail}>{detail}</Text>}
        </View>
      </View>
    </RadioCard>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 21 },
  first: { marginTop: 20 },
  options: { gap: 12, marginTop: 13 },

  option: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: 24, height: 24 },
  logo: { width: 28, height: 28 },
  optionText: { flex: 1 },
  title: { ...typography.button, color: colors.textPrimary },
  detail: { ...typography.caption, lineHeight: 18, color: colors.textMuted },

  footer: { marginTop: -7, gap: 9 },
  total: { ...typography.body, color: colors.primary, textAlign: 'center' },
  amount: { fontFamily: fonts.bold },
  error: { color: colors.danger },
});
