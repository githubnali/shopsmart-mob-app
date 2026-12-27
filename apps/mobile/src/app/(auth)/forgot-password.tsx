import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { requestPasswordReset } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { StepIntro } from '@/features/auth/StepIntro';
import { checkEmailOrPhone } from '@/features/auth/validation';

/** Password reset, step 1: who are you? (screens FP-01, FP-02) */
export default function ForgotPasswordScreen() {
  const [identifier, setIdentifier] = useState(''); // email or phone
  const [leftField, setLeftField] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const identifierError = checkEmailOrPhone(identifier);

  const submit = async () => {
    if (identifierError || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { challengeId } = await requestPasswordReset(identifier.trim());
      router.push({ pathname: '/reset-code', params: { identifier: identifier.trim(), challengeId } });
    } catch (problem) {
      setError(messageOf(problem));
    }
    setSubmitting(false);
  };

  return (
    <FormScreen
      header={<BackHeader fallback="/login" />}
      footer={<Button title="Continue" onPress={submit} disabled={!!identifierError} loading={submitting} />}>
      <StepIntro title="Forgot password?">
        Don’t worry, we’ll help you recover your password. Please enter your email or phone.
      </StepIntro>

      <View style={styles.fields}>
        <TextField
          label="Email or phone"
          placeholder="Enter your email or phone"
          value={identifier}
          onChangeText={(text) => {
            setIdentifier(text);
            setError('');
          }}
          onBlur={() => setLeftField(true)}
          error={error || (leftField && identifier ? identifierError : undefined)}
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          submitBehavior="submit"
          onSubmitEditing={submit}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { marginTop: 23 },
});
