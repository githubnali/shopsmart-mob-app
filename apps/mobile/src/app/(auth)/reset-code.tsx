import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { PromptLink } from '@/components/ui/PromptLink';
import { TextField } from '@/components/ui/TextField';
import { requestPasswordReset, verifyResetCode } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { openEmailApp } from '@/features/auth/openEmailApp';
import { setResetToken } from '@/features/auth/passwordReset';
import { StepIntro } from '@/features/auth/StepIntro';
import { useResendWait } from '@/features/auth/useResendWait';
import { colors, spacing, typography } from '@/theme/tokens';

const CODE_LENGTH = 4;

/** Password reset, step 2: enter the code we sent (screen FP-03). */
export default function ResetCodeScreen() {
  const { identifier = '' } = useLocalSearchParams<{ identifier?: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { wait, startWait, clearWait } = useResendWait();

  // The design only covers email; a phone number gets the same screen with "phone" wording.
  const isPhone = !!identifier && !identifier.includes('@');

  const submit = async () => {
    if (code.length < CODE_LENGTH || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { resetToken } = await verifyResetCode(identifier, code);
      if (resetToken) {
        setResetToken(resetToken);
        // The code is used up now, so "back" from the next screen should skip this one.
        router.replace('/reset-password');
        return;
      }
      setCode('');
      setError('That code is not correct. Please try again.');
    } catch {
      setError('Something went wrong. Please try again.');
    }
    setSubmitting(false);
  };

  const resend = async () => {
    startWait();
    setCode('');
    setError('');
    try {
      await requestPasswordReset(identifier);
    } catch {
      clearWait();
      setError('Could not send a new code. Please try again.');
    }
  };

  const openEmail = async () => {
    setNotice('');
    try {
      await openEmailApp();
    } catch {
      setNotice('We could not open your email app. Please open it yourself to find the code.');
    }
  };

  return (
    <FormScreen
      header={<BackHeader fallback="/forgot-password" />}
      footer={
        <View style={styles.footer}>
          {!!notice && (
            <Text style={styles.notice} accessibilityLiveRegion="polite">
              {notice}
            </Text>
          )}
          <Button title="Continue" onPress={submit} disabled={code.length < CODE_LENGTH} loading={submitting} />
          {!isPhone && <Button title="Open email" variant="outline" onPress={openEmail} />}
        </View>
      }>
      <StepIntro title={isPhone ? 'Check your phone' : 'Check email'} highlight={identifier}>
        We’ve sent a {CODE_LENGTH}-digit code to your {isPhone ? 'phone' : 'email'}
      </StepIntro>

      <View style={styles.fields}>
        <TextField
          label="Code"
          placeholder="Enter your code"
          value={code}
          onChangeText={(text) => {
            setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH));
            setError('');
          }}
          error={error}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          onSubmitEditing={submit}
        />
      </View>

      <View style={styles.resend}>
        <PromptLink
          size="small"
          prompt="Didn’t receive the code?"
          link={wait > 0 ? `Resend in ${wait}s` : 'Resend'}
          disabled={wait > 0}
          onPress={resend}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { marginTop: 23 },
  resend: { marginTop: 13, paddingHorizontal: spacing.xs },
  footer: { gap: spacing.md },
  notice: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
});
