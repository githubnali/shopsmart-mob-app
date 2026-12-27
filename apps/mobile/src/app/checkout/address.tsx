import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { RadioCard } from '@/components/ui/RadioCard';
import { AddressGate } from '@/features/checkout/AddressGate';
import { addressLines, addressTitle, MAX_ADDRESSES, selectAddress, useAddresses } from '@/features/checkout/addresses';
import { AddressText } from '@/features/checkout/AddressText';
import { colors, spacing, typography } from '@/theme/tokens';

/** Choose where the order goes (screen ADDR-01). Opened from Profile, it has no "Go to payment". */
export default function AddressScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const checkout = from !== 'profile';
  const title = checkout ? 'Select delivery address' : 'Delivery addresses';
  const fallback = checkout ? '/cart' : '/profile';

  return (
    <AddressGate title={title} fallback={fallback}>
      <AddressList title={title} fallback={fallback} checkout={checkout} />
    </AddressGate>
  );
}

type AddressListProps = { title: string; fallback: '/cart' | '/profile'; checkout: boolean };

function AddressList({ title, fallback, checkout }: AddressListProps) {
  const { addresses, selected } = useAddresses();
  const [picking, setPicking] = useState<string>(); // tapped, but the server has not answered yet
  const selectedId = picking ?? selected?.id;

  const pick = async (id: string) => {
    if (picking || id === selected?.id) return;
    setPicking(id);
    try {
      await selectAddress(id);
    } catch (problem) {
      showToast({ title: 'Address not changed', message: messageOf(problem), tone: 'error' });
    }
    setPicking(undefined);
  };

  return (
    <FormScreen
      divider={checkout}
      header={<ScreenHeader title={title} fallback={fallback} />}
      footer={
        checkout && (
          <Button
            title="Go to payment"
            onPress={() => router.push('/checkout/payment')}
            disabled={!selected}
            loading={!!picking}
          />
        )
      }>
      {addresses.length === 0 && <Text style={styles.empty}>You have no saved addresses yet.</Text>}
      <View style={styles.list} accessibilityRole="radiogroup">
        {addresses.map((address) => (
          <View key={address.id}>
            <RadioCard
              label={`${address.label}, ${addressLines(address)}`}
              minHeight={84}
              selected={address.id === selectedId}
              onPress={() => pick(address.id)}>
              <View style={styles.text}>
                <AddressText title={addressTitle(address)} lines={addressLines(address)} />
              </View>
            </RadioCard>
            <View style={styles.edit} pointerEvents="box-none">
              <IconButton
                icon={require('@/assets/images/icons/pencil.png')}
                label={`Edit ${address.label}`}
                color={colors.iconMuted}
                onPress={() => router.push({ pathname: '/checkout/add-address', params: { id: address.id } })}
              />
            </View>
          </View>
        ))}
        {addresses.length < MAX_ADDRESSES ? (
          <Button
            title="Add new address"
            variant="outline"
            size="small"
            icon={require('@/assets/images/icons/plus.png')}
            onPress={() => router.push('/checkout/add-address')}
          />
        ) : (
          <Text style={styles.full}>You can save up to {MAX_ADDRESSES} addresses.</Text>
        )}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  empty: { ...typography.body, color: colors.textMuted, marginTop: spacing.lg },
  list: { gap: spacing.md, paddingTop: spacing.lg },
  text: { paddingRight: 36 }, // leaves room for the pencil
  // On top of the card and not inside it, because a button inside a button cannot be read by screen readers.
  edit: { position: 'absolute', right: 49, top: 0, bottom: 0, justifyContent: 'center' },
  full: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
});
