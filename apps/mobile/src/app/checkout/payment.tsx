import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ApiProblem, messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { RadioCard } from '@/components/ui/RadioCard';
import { loadCart, useCart } from '@/features/cart/cart';
import { CartGate } from '@/features/cart/CartGate';
import { AddressGate } from '@/features/checkout/AddressGate';
import { useAddresses } from '@/features/checkout/addresses';
import { usePaymentOptions } from '@/features/checkout/cards';
import { useOnlinePayment } from '@/features/checkout/onlinePayment';
import { newOrderKey, placeOrder } from '@/features/orders/orders';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/**
 * Choose how to pay (screen PAY-01). Online means the page of the payment company, which offers cards, UPI and
 * internet banking itself. So those are one choice here.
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
  const { value: options, problem: optionsProblem } = usePaymentOptions();
  const [online, setOnline] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [problem, setProblem] = useState('');
  const started = useRef(false); // stops a quick double tap
  // The same for every try on this page. When only the answer got lost, trying again finds the first order.
  const [orderKey] = useState(newOrderKey);

  const showOrder = (number: string) => {
    // Back to the main screens first, so "back" from the thank-you page cannot return to payment.
    if (router.canDismiss()) router.dismissAll();
    router.push({ pathname: '/checkout/success', params: { number } });
  };
  const payment = useOnlinePayment(showOrder);

  const order = async () => {
    if (started.current || !address) return;
    started.current = true;
    setOrdering(true);
    setProblem('');
    try {
      if (online) {
        await payment.start(orderKey, address.id, bill.toPay);
        started.current = false;
        setOrdering(false);
      } else {
        showOrder(await placeOrder(orderKey, address.id, bill.toPay));
      }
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
    (online && payment.problem) ||
    (lines.length > 0 && !canOrder && 'Something in your cart has sold out. Please go back to your cart.') ||
    (!address && 'Please go back and choose a delivery address.');

  if (payment.waiting) {
    return (
      <FormScreen
        header={<ScreenHeader title="Payment" fallback="/cart" />}
        footer={
          <View style={styles.buttons}>
            <Button title="Open the payment page again" onPress={payment.openAgain} />
            <Button title="Choose another way to pay" variant="outline" onPress={payment.stop} />
          </View>
        }>
        <View style={styles.waiting}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.heading, styles.centered]} accessibilityRole="header">
            Waiting for your payment
          </Text>
          <Text style={styles.waitingText} accessibilityLiveRegion="polite">
            Pay {money(bill.toPay)} on the page that opened. Then come back here. Your order is placed by itself.
          </Text>
        </View>
      </FormScreen>
    );
  }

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
          <Button title={online ? `Pay ${money(bill.toPay)}` : 'Place order'} onPress={order} disabled={!canOrder || !address} loading={ordering} />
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
          selected={!online}
          onPress={() => setOnline(false)}
        />
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        Pay now
      </Text>
      <View style={styles.options}>
        <Option
          title="Pay online"
          detail={
            optionsProblem ??
            (!options
              ? 'One moment…'
              : !options.online
                ? 'Not possible right now'
                : options.practice
                  ? 'Practice page, no real money'
                  : 'Card, UPI, internet banking and more')
          }
          icon={require('@/assets/images/icons/card.png')}
          selected={online}
          disabled={!options?.online}
          onPress={() => setOnline(true)}
        />
      </View>
    </FormScreen>
  );
}

type OptionProps = {
  title: string;
  detail: string;
  icon: ImageProps['source'];
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
};

function Option({ title, detail, icon, selected, disabled, onPress }: OptionProps) {
  return (
    <RadioCard
      label={`${title}, ${detail}`}
      minHeight={68}
      selected={selected}
      disabled={disabled}
      onPress={onPress}>
      <View style={styles.option}>
        <View style={styles.circle}>
          <Image source={icon} style={styles.icon} tintColor={colors.primary} />
        </View>
        <View style={styles.optionText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.detail}>{detail}</Text>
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
  optionText: { flex: 1 },
  title: { ...typography.button, color: colors.textPrimary },
  detail: { ...typography.caption, lineHeight: 18, color: colors.textMuted },

  buttons: { gap: 12 },
  waiting: { alignItems: 'center', gap: 12, marginTop: 80 },
  centered: { textAlign: 'center' },
  waitingText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },

  footer: { marginTop: -7, gap: 9 },
  total: { ...typography.body, color: colors.primary, textAlign: 'center' },
  amount: { fontFamily: fonts.bold },
  error: { color: colors.danger },
});
