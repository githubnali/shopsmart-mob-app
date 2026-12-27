import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { resetPassword } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { getResetToken, setResetToken } from '@/features/auth/passwordReset';
import { endLogin } from '@/features/auth/session';
import { StepIntro } from '@/features/auth/StepIntro';
import { checkPassword } from '@/features/auth/validation';

/** Password reset, step 3: choose a new password (screen FP-04). */
export default function ResetPasswordScreen() {
  const [resetToken] = useState(getResetToken);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [leftPassword, setLeftPassword] = useState(false);
  const [leftConfirm, setLeftConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const confirmRef = useRef<TextInputInstance>(null);

  // Opened without entering a code first: start from the beginning.
  if (!resetToken) return <Redirect href="/forgot-password" />;

  const passwordError = checkPassword(password);
  const confirmError = confirm === password ? undefined : 'The passwords do not match';
  const canSubmit = !passwordError && !confirmError;

  const submit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await resetPassword(resetToken, password);
      setResetToken(undefined);
      // Clears the reset steps, so "back" from the success screen goes to Login.
      router.dismissTo('/login');
      router.push('/password-changed');
      endLogin(); // for someone who came here from Delete account, while logged in
      return;
    } catch (problem) {
      setError(messageOf(problem));
    }
    setSubmitting(false);
  };

  return (
    <FormScreen
      header={<BackHeader fallback="/forgot-password" />}
      footer={<Button title="Reset password" onPress={submit} disabled={!canSubmit} loading={submitting} />}>
      <StepIntro title="Reset your password">Please enter your new password below</StepIntro>

      <View style={styles.fields}>
        <TextField
          label="New password"
          placeholder="Enter new password"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setError('');
          }}
          onBlur={() => setLeftPassword(true)}
          error={leftPassword && password ? passwordError : undefined}
          secureTextEntry
          autoComplete="new-password"
          autoCapitalize="none"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <TextField
          ref={confirmRef}
          label="Confirm password"
          placeholder="Enter new password again"
          value={confirm}
          onChangeText={(text) => {
            setConfirm(text);
            setError('');
          }}
          onBlur={() => setLeftConfirm(true)}
          error={error || (leftConfirm && confirm ? confirmError : undefined)}
          secureTextEntry
          autoComplete="new-password"
          autoCapitalize="none"
          returnKeyType="go"
          submitBehavior="submit"
          onSubmitEditing={submit}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { marginTop: 23, gap: 21 },
});
