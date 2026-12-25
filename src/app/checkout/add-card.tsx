import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import {
  checkCardNumber,
  checkCvv,
  checkExpiry,
  cvvLength,
  formatCardNumber,
  formatExpiry,
  getBrand,
  saveCard,
} from '@/features/checkout/cards';
import { type LabelChoice, labelOf, LabelPicker } from '@/features/checkout/LabelPicker';
import { selectPayment } from '@/features/checkout/payment';

type Field = 'number' | 'expiry' | 'cvv';

/**
 * Add a card (screen CARD-01). The number and CVV stay on this screen and are gone when it closes.
 * When payments are real, the payment company's own fields replace these three boxes (see cards.ts).
 */
export default function AddCardScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fallback = from === 'profile' ? '/payment-methods' : '/checkout/payment';
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [name, setName] = useState('');
  const [label, setLabel] = useState<LabelChoice>({ picked: '', custom: '' });
  const [left, setLeft] = useState<Partial<Record<Field, boolean>>>({});
  const [saving, setSaving] = useState(false);

  const problems = {
    number: checkCardNumber(number),
    expiry: checkExpiry(expiry),
    cvv: checkCvv(cvv, number),
  };
  const canSave = !problems.number && !problems.expiry && !problems.cvv && !!name.trim() && !!labelOf(label);

  const leave = (field: Field) => () => setLeft((before) => ({ ...before, [field]: true }));
  /** A message appears only after leaving a box that has something in it. */
  const errorFor = (field: Field, value: string) => (left[field] && value ? problems[field] : undefined);

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const card = await saveCard({
        brand: getBrand(number),
        last4: number.slice(-4),
        expiry,
        label: labelOf(label),
      });
      if (from !== 'profile') selectPayment(card.id);
      if (router.canGoBack()) router.back();
      else router.replace(fallback);
    } catch {
      showToast({ title: 'Could not add the card. Please try again.', tone: 'error' });
      setSaving(false);
    }
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Add Credit or Debit Card" fallback={fallback} />}
      footer={<Button title="Add" onPress={save} disabled={!canSave} loading={saving} />}>
      <View style={styles.fields}>
        <TextField
          label="Card number"
          placeholder="Enter your 16-digit card number"
          value={number}
          onChangeText={(text) => setNumber(formatCardNumber(text))}
          onBlur={leave('number')}
          error={errorFor('number', number)}
          inputMode="numeric"
          autoComplete="cc-number"
        />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField
              label="Expiry"
              placeholder="MM/YY"
              value={expiry}
              onChangeText={(text) => setExpiry(formatExpiry(text))}
              onBlur={leave('expiry')}
              error={errorFor('expiry', expiry)}
              inputMode="numeric"
              autoComplete="cc-exp"
            />
          </View>
          <View style={styles.half}>
            <TextField
              label="CVV"
              placeholder="CVV"
              value={cvv}
              onChangeText={(text) => setCvv(text.replace(/\D/g, '').slice(0, cvvLength(number)))}
              onBlur={leave('cvv')}
              error={errorFor('cvv', cvv)}
              inputMode="numeric"
              autoComplete="cc-csc"
            />
          </View>
        </View>
        <TextField
          label="Name on card"
          placeholder="Enter the name on your card"
          value={name}
          onChangeText={setName}
          autoComplete="cc-name"
          autoCapitalize="words"
          maxLength={60}
        />
        <LabelPicker
          title="Use for"
          options={['Personal', 'Business']}
          value={label}
          onChange={setLabel}
          placeholder="For example, Family"
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 21, paddingTop: 17 },
  pair: { flexDirection: 'row', gap: 21 },
  half: { flex: 1 },
});
