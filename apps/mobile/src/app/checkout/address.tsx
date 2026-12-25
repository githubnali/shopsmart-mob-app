import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { RadioCard } from '@/components/ui/RadioCard';
import { addressLines, addressTitle, MAX_ADDRESSES, selectAddress, useAddresses } from '@/features/checkout/addresses';
import { AddressText } from '@/features/checkout/AddressText';
import { spacing } from '@/theme/tokens';

/** Choose where the order goes (screen ADDR-01). Opened from Profile, it has no "Go to payment". */
export default function AddressScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { addresses, selected } = useAddresses();
  const checkout = from !== 'profile';

  return (
    <FormScreen
      divider={checkout}
      header={
        <ScreenHeader
          title={checkout ? 'Select delivery address' : 'Delivery addresses'}
          fallback={checkout ? '/cart' : '/profile'}
        />
      }
      footer={
        checkout && (
          <Button title="Go to payment" onPress={() => router.push('/checkout/payment')} disabled={!selected} />
        )
      }>
      <View style={styles.list} accessibilityRole="radiogroup">
        {addresses.map((address) => (
          <RadioCard
            key={address.id}
            label={`${address.label}, ${addressLines(address)}`}
            minHeight={84}
            selected={address.id === selected?.id}
            onPress={() => selectAddress(address.id)}>
            <AddressText title={addressTitle(address)} lines={addressLines(address)} />
          </RadioCard>
        ))}
        {addresses.length < MAX_ADDRESSES && (
          <Button
            title="Add new address"
            variant="outline"
            size="small"
            icon={require('@/assets/images/icons/plus.png')}
            onPress={() => router.push('/checkout/add-address')}
          />
        )}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md, paddingTop: spacing.lg },
});
