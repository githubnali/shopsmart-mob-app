import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApiProblem, messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { CodeInput } from '@/components/ui/CodeInput';
import { IconButton } from '@/components/ui/IconButton';
import { PromptLink } from '@/components/ui/PromptLink';
import { confirmCode, requestCode } from '@/features/account/accountApi';
import { type Contact, getPendingChange, type PendingChange, setPendingChange } from '@/features/account/pendingChange';
import { codeMessage, resendCode } from '@/features/auth/authApi';
import { useResendWait } from '@/features/auth/useResendWait';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { formatPhone } from '@/utils/phone';

const CODE_LENGTH = 4;

/** Enter the code sent to a new phone or email (screen ACC-03). */
export default function VerifyChangeScreen() {
  const [change] = useState(getPendingChange);
  // This screen has it now. Nothing else should keep it, because there can be a password in it.
  useEffect(() => setPendingChange(undefined), []);
  return change ? <VerifyChange change={change} /> : <Redirect href="/account" />;
}

function VerifyChange({ change }: { change: PendingChange }) {
  const contacts: Contact[] =
    change.type === 'recovery' ? [{ channel: 'phone', value: change.draft.phone, password: '' }] : change.contacts;
  const [step, setStep] = useState(0); // a new phone and a new email are confirmed one after the other
  const [challengeId, setChallengeId] = useState<string | undefined>(change.challengeId); // empty when sending failed
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { wait, startWait, clearWait } = useResendWait(true);

  const contact = contacts[step];
  const isPhone = contact.channel === 'phone';

  const finish = () => {
    if (change.type === 'account') showToast({ title: 'Account details saved' });
    else {
      showToast({
        title: 'Alternate recovery',
        message: change.draft.id ? 'Successfully updated' : 'Successfully added now',
      });
    }
    router.dismissTo('/account');
  };

  /** Sends the code for the second one, once the first is saved. */
  const sendNext = async (next: number) => {
    setStep(next);
    setChallengeId(undefined);
    startWait();
    try {
      setChallengeId(await requestCode(contacts[next]));
    } catch (problem) {
      clearWait();
      setError(messageOf(problem));
    }
  };

  const verify = async () => {
    if (code.length < CODE_LENGTH || !challengeId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await confirmCode(challengeId, code);
      setCode('');
      if (step + 1 === contacts.length) {
        finish();
        return;
      }
      await sendNext(step + 1);
    } catch (problem) {
      setCode('');
      setError(codeMessage(problem));
    }
    setSubmitting(false);
  };

  const resend = async () => {
    setCode('');
    setError('');
    if (!challengeId) return sendNext(step);
    startWait();
    try {
      await resendCode(challengeId);
    } catch (problem) {
      const tooSoon = problem instanceof ApiProblem && problem.code === 'OTP_RESEND_TOO_SOON';
      if (tooSoon) startWait(Number(problem.details.retryAfterSec));
      else clearWait();
      setError(messageOf(problem));
    }
  };

  const explanation =
    change.type === 'recovery'
      ? 'We’ve sent you a four-digit code on the following number you chose to set as alternate recovery.'
      : `We’ve sent a four-digit code to your new ${isPhone ? 'phone number' : 'email'}. Enter it here to save the change.`;

  return (
    <FormScreen
      header={<ScreenHeader title={isPhone ? 'Verify number' : 'Verify email'} fallback="/account" />}
      footer={
        <Button title="Verify" onPress={verify} disabled={code.length < CODE_LENGTH || !challengeId} loading={submitting} />
      }>
      <Text style={styles.title} accessibilityRole="header">
        Enter code
      </Text>
      <Text style={styles.text}>{explanation}</Text>
      <View style={styles.contact}>
        <Text style={styles.value} numberOfLines={1}>
          {isPhone ? formatPhone(contact.value) : contact.value}
        </Text>
        <IconButton
          icon={require('@/assets/images/icons/pencil.png')}
          label={isPhone ? 'Change number' : 'Change email'}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/account'))}
        />
      </View>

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
  title: { ...typography.h2, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, marginTop: 28 },
  text: { ...typography.body, lineHeight: 22, color: colors.textSecondary, marginTop: 7 },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9, marginBottom: spacing.xl },
  value: { ...typography.body, fontFamily: fonts.semibold, flexShrink: 1 },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
  resend: { marginTop: spacing.lg },
});
