import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { CodeInput } from '@/components/ui/CodeInput';
import { Spinner } from '@/components/ui/Spinner';
import { resendCode, verifyCode } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { enterApp } from '@/features/auth/enterApp';
import { StepIntro } from '@/features/auth/StepIntro';
import { useResendWait } from '@/features/auth/useResendWait';
import { colors, spacing, typography } from '@/theme/tokens';

const CODE_LENGTH = 4;

/** Email code entry (screens AUTH-04..06) and the "Verifying" loader (AUTH-07). */
export default function VerifyScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const { wait: resendWait, startWait, clearWait } = useResendWait();

  const verify = async () => {
    if (code.length < CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-digit code`);
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const { ok } = await verifyCode(email ?? '', code);
      if (ok) {
        enterApp();
        return;
      }
      setCode('');
      setError('That code is not correct. Please try again.');
    } catch {
      setError('Something went wrong. Please try again.');
    }
    setVerifying(false);
  };

  const resend = async () => {
    startWait();
    setCode('');
    setError('');
    try {
      await resendCode(email ?? '');
    } catch {
      clearWait();
      setError('Could not send a new code. Please try again.');
    }
  };

  if (verifying) {
    return (
      <View style={styles.loader}>
        <Spinner />
        <Text style={styles.loaderText} accessibilityLiveRegion="polite">
          Verifying your email please wait
        </Text>
      </View>
    );
  }

  return (
    <FormScreen
      header={<BackHeader fallback="/signup" />}
      footer={
        <View style={styles.footer}>
          <Button title="Verify" onPress={verify} />
          <Button
            title={resendWait > 0 ? `Resend code in ${resendWait}s` : 'Resend code'}
            variant="outline"
            onPress={resend}
            disabled={resendWait > 0}
          />
        </View>
      }>
      <StepIntro title="Verification">
        Let us verify your email. We have sent a code to {email ? `your email ID ${email}` : 'your email'}
      </StepIntro>

      <Text style={styles.label}>Code</Text>
      <CodeInput
        value={code}
        length={CODE_LENGTH}
        invalid={!!error}
        onChange={(next) => {
          setCode(next);
          setError('');
        }}
      />
      {!!error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  label: { ...typography.body, marginTop: 22, marginBottom: 13 },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
  footer: { gap: spacing.md },
  loader: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 21 },
  loaderText: { ...typography.body, fontSize: 16, lineHeight: 24 },
});
