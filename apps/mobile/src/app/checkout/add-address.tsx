import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { PhoneField } from '@/components/ui/PhoneField';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/features/auth/session';
import { checkPhone, checkPostalCode } from '@/features/auth/validation';
import { AddressGate } from '@/features/checkout/AddressGate';
import { type Address, addAddress, deleteAddress, editAddress, useAddresses } from '@/features/checkout/addresses';
import { choiceOf, type LabelChoice, labelOf, LabelPicker } from '@/features/checkout/LabelPicker';

const LABELS = ['Home', 'Work'];

/** Adds a delivery address, or changes the one in `id`. There is no design for it yet; it follows the other forms. */
export default function AddAddressScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (!id) return <AddressForm />;
  return (
    <AddressGate title="Edit address" fallback="/checkout/address">
      <EditAddress id={id} />
    </AddressGate>
  );
}

function EditAddress({ id }: { id: string }) {
  const { addresses } = useAddresses();
  // Kept from when the page opened, so the form does not vanish at the moment its address is deleted.
  const [address] = useState(() => addresses.find((item) => item.id === id));

  if (address) return <AddressForm address={address} />;
  return (
    <FormScreen header={<ScreenHeader title="Edit address" fallback="/checkout/address" />}>
      <EmptyState title="Address not found" message="It may have been deleted." />
    </FormScreen>
  );
}

function AddressForm({ address }: { address?: Address }) {
  const user = useUser();
  const [recipient, setRecipient] = useState(address?.recipient ?? user.fullName);
  const [phone, setPhone] = useState(address?.phone ?? user.phone);
  const [leftPhone, setLeftPhone] = useState(false);
  const [street, setStreet] = useState(address?.street ?? '');
  const [city, setCity] = useState(address?.city ?? '');
  const [state, setState] = useState(address?.state ?? '');
  const [postalCode, setPostalCode] = useState(address?.postalCode ?? '')
  const [leftPostalCode, setLeftPostalCode] = useState(false);
  const [country, setCountry] = useState(address?.country ?? '');
  const [label, setLabel] = useState<LabelChoice>(choiceOf(address?.label ?? 'Home', LABELS));
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const values = {
    label: labelOf(label),
    recipient: recipient.trim(),
    phone,
    street: street.trim(),
    city: city.trim(),
    state: state.trim(),
    postalCode: postalCode.trim(),
    country: country.trim(),
  };
  const phoneError = checkPhone(phone);
  const postalCodeError = checkPostalCode(postalCode);
  const canSave =
    Object.values(values).every(Boolean) && values.recipient.length >= 2 && !phoneError && !postalCodeError;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/checkout/address'));

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await (address ? editAddress(address.id, values) : addAddress(values));
      showToast({ title: address ? 'Address changed' : 'Address added' });
      close();
    } catch (problem) {
      showToast({ title: 'Address not saved', message: messageOf(problem), tone: 'error' });
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!address || deleting) return;
    setDeleting(true);
    try {
      await deleteAddress(address.id);
      showToast({ title: 'Address deleted' });
      setAskDelete(false);
      close();
    } catch (problem) {
      setAskDelete(false);
      setDeleting(false);
      showToast({ title: 'Address not deleted', message: messageOf(problem), tone: 'error' });
    }
  };

  return (
    <FormScreen
      header={<ScreenHeader title={address ? 'Edit address' : 'Add new address'} fallback="/checkout/address" />}
      footer={<Button title="Save address" onPress={save} disabled={!canSave} loading={saving} />}>
      <View style={styles.fields}>
        <TextField label="Full name" value={recipient} onChangeText={setRecipient} autoComplete="name" maxLength={60} />
        <PhoneField
          label="Phone"
          value={phone}
          onChange={setPhone}
          onBlur={() => setLeftPhone(true)}
          error={leftPhone && phone ? phoneError : undefined}
        />
        <TextField
          label="Address"
          placeholder="House number and street"
          value={street}
          onChangeText={setStreet}
          autoComplete="street-address"
          maxLength={120}
        />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label="City" value={city} onChangeText={setCity} maxLength={60} />
          </View>
          <View style={styles.half}>
            <TextField label="State" value={state} onChangeText={setState} maxLength={60} />
          </View>
        </View>
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField
              label="Postal code"
              value={postalCode}
              onChangeText={setPostalCode}
              autoComplete="postal-code"
              autoCapitalize="characters"
              maxLength={10}
              onBlur={() => setLeftPostalCode(true)}
              error={leftPostalCode && postalCode ? postalCodeError : undefined}
            />
          </View>
          <View style={styles.half}>
            <TextField label="Country" value={country} onChangeText={setCountry} autoComplete="country" maxLength={60} />
          </View>
        </View>
        <LabelPicker
          title="Save as"
          options={LABELS}
          value={label}
          onChange={setLabel}
          placeholder="For example, Parents"
        />
        {address && <Button title="Delete address" variant="outline" onPress={() => setAskDelete(true)} />}
      </View>
      <ConfirmDialog
        visible={askDelete}
        title="Delete address?"
        message={`${address?.label} will be removed from your saved addresses.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 25, paddingTop: 17 },
  pair: { flexDirection: 'row', gap: 21 },
  half: { flex: 1 },
});
