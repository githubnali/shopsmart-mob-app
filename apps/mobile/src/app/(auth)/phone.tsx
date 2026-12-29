import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { PhoneField } from '@/components/ui/PhoneField';
import { sendPhoneCode } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { StepIntro } from '@/features/auth/StepIntro';
import { checkPhone } from '@/features/auth/validation';

/** Log in or sign up with a phone number: we send a code to it. No design: made in the same style. */
export default function PhoneScreen() {
  const [phone, setPhone] = useState('');
  const [leftField, setLeftField] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const phoneError = checkPhone(phone);

  const submit = async () => {
    if (phoneError || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { challengeId } = await sendPhoneCode(phone);
      router.push({ pathname: '/verify', params: { phone, challengeId } });
    } catch (problem) {
      setError(messageOf(problem));
    }
    setSubmitting(false);
  };

  return (
    <FormScreen
      header={<BackHeader fallback="/login" />}
      footer={<Button title="Send code" onPress={submit} disabled={!!phoneError} loading={submitting} />}>
      <StepIntro title="Continue with phone">
        Enter your mobile number. We send you a code to log in, or to create your account.
      </StepIntro>
      <View style={styles.fields}>
        <PhoneField
          label="Phone"
          value={phone}
          onChange={(digits) => {
            setPhone(digits);
            setError('');
          }}
          onBlur={() => setLeftField(true)}
          error={error || (leftField && phone ? phoneError : undefined)}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({ fields: { marginTop: 23 } });
