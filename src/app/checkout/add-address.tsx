import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { PhoneField } from '@/components/ui/PhoneField';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/features/auth/session';
import { checkPhone } from '@/features/auth/validation';
import { addAddress } from '@/features/checkout/addresses';
import { type LabelChoice, labelOf, LabelPicker } from '@/features/checkout/LabelPicker';

/** Form for a new delivery address. There is no design for it yet; it follows the other forms. */
export default function AddAddressScreen() {
  const user = useUser();
  const [recipient, setRecipient] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [leftPhone, setLeftPhone] = useState(false);
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('');
  const [label, setLabel] = useState<LabelChoice>({ picked: 'Home', custom: '' });
  const [saving, setSaving] = useState(false);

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
  const canSave = Object.values(values).every(Boolean) && !phoneError && values.postalCode.length >= 3;

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await addAddress(values);
      showToast({ title: 'Address added' });
      if (router.canGoBack()) router.back();
      else router.replace('/checkout/address');
    } catch {
      showToast({ title: 'Could not save the address. Please try again.', tone: 'error' });
      setSaving(false);
    }
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Add new address" fallback="/checkout/address" />}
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
            />
          </View>
          <View style={styles.half}>
            <TextField label="Country" value={country} onChangeText={setCountry} autoComplete="country" maxLength={60} />
          </View>
        </View>
        <LabelPicker
          title="Save as"
          options={['Home', 'Work']}
          value={label}
          onChange={setLabel}
          placeholder="For example, Parents"
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 25, paddingTop: 17 },
  pair: { flexDirection: 'row', gap: 21 },
  half: { flex: 1 },
});
