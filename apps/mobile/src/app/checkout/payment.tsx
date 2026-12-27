import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { RadioCard } from '@/components/ui/RadioCard';
import { useCart } from '@/features/cart/cart';
import { CartGate } from '@/features/cart/CartGate';
import { AddressGate } from '@/features/checkout/AddressGate';
import { useAddresses } from '@/features/checkout/addresses';
import { useCards } from '@/features/checkout/cards';
import { selectPayment, usePaymentChoice } from '@/features/checkout/payment';
import { placeOrder } from '@/features/orders/orders';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Choose how to pay (screen PAY-01). */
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
  const cards = useCards();
  const choice = usePaymentChoice();
  const [paying, setPaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const started = useRef(false); // stops a quick double tap from ordering twice

  const pay = async () => {
    if (started.current) return;
    started.current = true;
    setPaying(true);
    setFailed(false);
    try {
      const number = await placeOrder(choice);
      selectPayment('');
      // Back to the main screens first, so "back" from the thank-you page cannot return to payment.
      if (router.canDismiss()) router.dismissAll();
      router.push({ pathname: '/checkout/success', params: { number } });
    } catch {
      started.current = false;
      setPaying(false);
      setFailed(true);
    }
  };

  const option = (id: string, title: string, icon: ImageProps['source'], logo?: boolean) => (
    <Option id={id} title={title} icon={icon} logo={logo} selected={choice === id} />
  );

  return (
    <FormScreen
      divider
      header={<ScreenHeader title="Payment" fallback="/cart" />}
      footer={
        <View style={styles.footer}>
          {lines.length > 0 && !canOrder ? (
            <Text style={[styles.total, styles.error]} accessibilityLiveRegion="polite">
              Something in your cart has sold out. Please go back to your cart.
            </Text>
          ) : !address ? (
            <Text style={[styles.total, styles.error]} accessibilityLiveRegion="polite">
              Please go back and choose a delivery address.
            </Text>
          ) : failed ? (
            <Text style={[styles.total, styles.error]} accessibilityLiveRegion="polite">
              Payment did not go through. Please try again.
            </Text>
          ) : (
            <Text style={styles.total}>
              {lines.length} {lines.length === 1 ? 'item' : 'items'} bill total{' '}
              <Text style={styles.amount}>{money(bill.toPay)}</Text>
            </Text>
          )}
          <Button
            title="Make payment"
            onPress={pay}
            disabled={!choice || !canOrder || !address}
            loading={paying}
          />
        </View>
      }>
      <Text style={[styles.heading, styles.first]} accessibilityRole="header">
        Recommended
      </Text>
      <View style={styles.recommended}>
        {cards.map((card) => (
          <Option
            key={card.id}
            id={card.id}
            title={card.label}
            detail={`***** ${card.last4}`}
            icon={
              card.brand === 'Visa'
                ? require('@/assets/images/checkout/visa.png')
                : require('@/assets/images/icons/card.png')
            }
            logo={card.brand === 'Visa'}
            selected={choice === card.id}
          />
        ))}
        {option('google-pay', 'Google Pay', require('@/assets/images/checkout/google-pay.png'), true)}
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        Others
      </Text>
      <View style={styles.others}>
        <Option
          id="add"
          title="Credit or Debit Card"
          icon={require('@/assets/images/icons/card.png')}
          selected={false}
          onPress={() => router.push('/checkout/add-card')}
        />
        {option('net-banking', 'Internet banking', require('@/assets/images/icons/bank.png'))}
        {option('cod', 'Cash on delivery', require('@/assets/images/icons/cash.png'))}
      </View>
    </FormScreen>
  );
}

type OptionProps = {
  id: string;
  title: string;
  detail?: string;
  icon: ImageProps['source'];
  /** Logos keep their own colours. */
  logo?: boolean;
  selected: boolean;
  /** Opens something instead of picking this way to pay, and shows "+ ADD". */
  onPress?: () => void;
};

function Option({ id, title, detail, icon, logo, selected, onPress }: OptionProps) {
  return (
    <RadioCard
      label={detail ? `${title}, ${detail}` : title}
      minHeight={68}
      selected={selected}
      onPress={onPress ?? (() => selectPayment(id))}
      action={onPress && <Text style={styles.add}>+ ADD</Text>}>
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
  recommended: { gap: 8, marginTop: 13 },
  others: { gap: 12, marginTop: 13 },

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
  add: { ...typography.body, fontFamily: fonts.semibold, color: colors.primary },

  footer: { marginTop: -7, gap: 9 },
  total: { ...typography.body, color: colors.primary, textAlign: 'center' },
  amount: { fontFamily: fonts.bold },
  error: { color: colors.danger },
});
