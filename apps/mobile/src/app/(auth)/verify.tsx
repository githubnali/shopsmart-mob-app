import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApiProblem, messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { CodeInput } from '@/components/ui/CodeInput';
import { Spinner } from '@/components/ui/Spinner';
import { codeMessage, resendCode, verifyCode } from '@/features/auth/authApi';
import { BackHeader } from '@/features/auth/BackHeader';
import { enterApp } from '@/features/auth/enterApp';
import { StepIntro } from '@/features/auth/StepIntro';
import { useResendWait } from '@/features/auth/useResendWait';
import { colors, spacing, typography } from '@/theme/tokens';
import { formatPhone } from '@/utils/phone';

/** Code entry after signing up (screens AUTH-04..06), or for a phone number, and the "Verifying" loader (AUTH-07). */
export default function VerifyScreen() {
  const { email, phone, challengeId } = useLocalSearchParams<{ email?: string; phone?: string; challengeId?: string }>();
  const codeLength = phone ? 6 : 4; // longer when it can open an existing account
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const { wait: resendWait, startWait, clearWait } = useResendWait(true);

  // Opened without signing up first.
  if (!challengeId) return <Redirect href="/signup" />;

  const verify = async () => {
    if (code.length < codeLength) {
      setError(`Enter the ${codeLength}-digit code`);
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const { phoneToken } = await verifyCode(challengeId, code);
      // A new number: the code is used up, so "back" from the form should skip this page.
      if (phoneToken) router.replace({ pathname: '/signup', params: { phone, phoneToken } });
      else enterApp();
      return;
    } catch (problem) {
      setCode('');
      setError(codeMessage(problem));
    }
    setVerifying(false);
  };

  const resend = async () => {
    startWait();
    setCode('');
    setError('');
    try {
      await resendCode(challengeId);
    } catch (problem) {
      const tooSoon = problem instanceof ApiProblem && problem.code === 'OTP_RESEND_TOO_SOON';
      if (tooSoon) startWait(Number(problem.details.retryAfterSec));
      else clearWait();
      setError(messageOf(problem));
    }
  };

  if (verifying) {
    return (
      <View style={styles.loader}>
        <Spinner />
        <Text style={styles.loaderText} accessibilityLiveRegion="polite">
          Verifying your {phone ? 'number' : 'email'} please wait
        </Text>
      </View>
    );
  }

  return (
    <FormScreen
      header={<BackHeader fallback={phone ? '/phone' : '/signup'} />}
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
        {phone
          ? `We have sent a code to +91 ${formatPhone(phone)}`
          : `Let us verify your email. We have sent a code to ${email ? `your email ID ${email}` : 'your email'}`}
      </StepIntro>

      <Text style={styles.label}>Code</Text>
      <CodeInput
        value={code}
        length={codeLength}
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
