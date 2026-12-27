import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { chooseCoupon, type Offer, removeCoupon, useCart } from '@/features/cart/cart';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Coupons for the cart. One can be used per order. No design: made in the same style. */
export default function OffersScreen() {
  const { offers, coupon } = useCart();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();

  const apply = (offer: Offer) => {
    chooseCoupon(offer.code);
    showToast({ title: `${offer.code} applied`, message: `You save ${money(offer.saves)}` });
    if (router.canGoBack()) router.back();
    else router.replace('/cart');
  };

  const applyTyped = () => {
    const offer = offers.find((item) => item.code === code.trim().toUpperCase());
    if (!offer) setError('We do not know this code. Please check it.');
    else if (offer.reason) setError(offer.reason);
    else apply(offer);
  };

  return (
    <FormScreen header={<ScreenHeader title="Offers" fallback="/cart" />}>
      <View style={styles.enter}>
        <View style={styles.field}>
          <TextField
            label="Offer code"
            hideLabel
            placeholder="Enter a code"
            value={code}
            onChangeText={(text) => {
              setCode(text);
              setError(undefined);
            }}
            onSubmitEditing={() => code.trim() && applyTyped()}
            error={error}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
          />
        </View>
        <Button title="Apply" onPress={applyTyped} disabled={!code.trim()} style={styles.apply} />
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        Your offers
      </Text>
      <View style={styles.list}>
        {offers.map((offer) => {
          const applied = offer.code === coupon?.code;
          return (
            <View key={offer.code} style={[styles.card, applied && styles.applied]}>
              <View style={styles.text}>
                <Text style={[styles.code, !!offer.reason && styles.off]}>{offer.code}</Text>
                <Text style={styles.title}>{offer.title}</Text>
                <Text style={[styles.note, !offer.reason && styles.saves]}>
                  {offer.reason ?? (applied ? `Applied. You save ${money(offer.saves)}` : `You save ${money(offer.saves)}`)}
                </Text>
              </View>
              {!offer.reason && (
                <Button
                  title={applied ? 'Remove' : 'Use'}
                  variant="outline"
                  size="small"
                  onPress={applied ? removeCoupon : () => apply(offer)}
                />
              )}
            </View>
          );
        })}
      </View>
      <Text style={styles.rule}>You can use one offer per order.</Text>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  enter: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  field: { flex: 1 },
  apply: { height: 48 },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 24 },
  list: { gap: spacing.md, marginTop: 13 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  applied: { borderColor: colors.success },
  text: { flex: 1, gap: 3 },
  code: { ...typography.button, color: colors.textPrimary },
  off: { color: colors.textMuted },
  title: { ...typography.body, color: colors.textSecondary },
  note: { ...typography.caption, color: colors.textMuted },
  saves: { fontFamily: fonts.semibold, color: colors.success },
  rule: { ...typography.caption, color: colors.textMuted, marginTop: spacing.lg },
});
