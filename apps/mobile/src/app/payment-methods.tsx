import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { removeCard, type SavedCard, useCards } from '@/features/checkout/cards';
import { selectPayment, usePaymentChoice } from '@/features/checkout/payment';
import { colors, radius, spacing, typography } from '@/theme/tokens';

/** Saved cards, opened from Profile. No design: made in the same style. */
export default function PaymentMethodsScreen() {
  const cards = useCards();
  const choice = usePaymentChoice();
  const [toRemove, setToRemove] = useState<SavedCard>();

  const remove = () => {
    if (toRemove) {
      removeCard(toRemove.id);
      if (choice === toRemove.id) selectPayment('');
    }
    setToRemove(undefined);
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Payment methods" fallback="/profile" />}
      footer={
        <Button
          title="Add a card"
          onPress={() => router.push({ pathname: '/checkout/add-card', params: { from: 'profile' } })}
        />
      }>
      {cards.length === 0 ? (
        <EmptyState title="No saved cards" message="Add a card to pay faster next time." />
      ) : (
        <View style={styles.list}>
          {cards.map((card) => (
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
                <Text style={styles.title}>{card.label}</Text>
                <Text style={styles.detail}>
                  {card.brand} ***** {card.last4}
                </Text>
                <Text style={styles.detail}>Expires {card.expiry}</Text>
              </View>
              <IconButton
                icon={require('@/assets/images/icons/trash.png')}
                label={`Remove ${card.label} card ending in ${card.last4}`}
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
        onConfirm={remove}
        onCancel={() => setToRemove(undefined)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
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
