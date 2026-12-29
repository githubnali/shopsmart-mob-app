import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { paymentStore, removeCard, type SavedCard, usePaymentOptions } from '@/features/checkout/cards';
import { colors, radius, spacing, typography } from '@/theme/tokens';

/** Saved cards, opened from Profile. A card is added while paying, on the payment company's page. No design. */
export default function PaymentMethodsScreen() {
  const { value, problem } = usePaymentOptions();
  const [toRemove, setToRemove] = useState<SavedCard>();

  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    if (!toRemove) return;
    setRemoving(true);
    try {
      await removeCard(toRemove.id);
    } catch (error) {
      showToast({ title: 'Card not removed', message: messageOf(error), tone: 'error' });
    }
    setRemoving(false);
    setToRemove(undefined);
  };

  return (
    <FormScreen header={<ScreenHeader title="Payment methods" fallback="/profile" />}>
      {!value ? (
        problem ? (
          <>
            <EmptyState title="We cannot show your cards" message={problem} />
            <Button title="Try again" variant="outline" onPress={() => void paymentStore.load()} />
          </>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.loading} />
        )
      ) : value.cards.length === 0 ? (
        <EmptyState title="No saved cards" message="When you pay online, you can save your card for next time." />
      ) : (
        <View style={styles.list}>
          {value.cards.map((card) => (
            <View key={card.id} style={styles.card}>
              <View style={styles.circle}>
                {card.brand === 'Visa' ? (
                  <Image source={require('@/assets/images/checkout/visa.png')} style={styles.logo} />
                ) : (
                  <Image
                    source={require('@/assets/images/icons/card.png')}
                    style={styles.icon}
                    tintColor={colors.primary}
                  />
                )}
              </View>
              <View style={styles.text}>
                <Text style={styles.title}>
                  {card.brand} ***** {card.last4}
                </Text>
                <Text style={styles.detail}>Expires {card.expiry}</Text>
              </View>
              <IconButton
                icon={require('@/assets/images/icons/trash.png')}
                label={`Remove ${card.brand} card ending in ${card.last4}`}
                color={colors.delete}
                onPress={() => setToRemove(card)}
              />
            </View>
          ))}
        </View>
      )}

      <ConfirmDialog
        visible={!!toRemove}
        title="Remove card?"
        message={toRemove ? `Your ${toRemove.brand} card ending in ${toRemove.last4} will be removed.` : ''}
        confirmLabel="Remove"
        loading={removing}
        onConfirm={remove}
        onCancel={() => setToRemove(undefined)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40 },
  list: { gap: spacing.md, marginTop: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  circle: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 28, height: 28 },
  icon: { width: 24, height: 24 },
  text: { flex: 1 },
  title: { ...typography.button, color: colors.textPrimary },
  detail: { ...typography.caption, lineHeight: 18, color: colors.textMuted },
});
