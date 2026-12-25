import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { CodeInput } from '@/components/ui/CodeInput';
import { IconButton } from '@/components/ui/IconButton';
import { PromptLink } from '@/components/ui/PromptLink';
import { confirmContact, confirmRecoveryPhone, requestCode } from '@/features/account/accountApi';
import {
  type Contact,
  getPendingChange,
  type PendingChange,
  setPendingChange,
} from '@/features/account/pendingChange';
import { useResendWait } from '@/features/auth/useResendWait';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { formatPhone } from '@/utils/phone';

const CODE_LENGTH = 4;

/** Enter the code sent to a new phone or email (screen ACC-03). */
export default function VerifyChangeScreen() {
  const [change] = useState(getPendingChange);
  return change ? <VerifyChange change={change} /> : <Redirect href="/account" />;
}

function VerifyChange({ change }: { change: PendingChange }) {
  const contacts: Contact[] =
    change.type === 'recovery' ? [{ channel: 'phone', value: change.draft.phone }] : change.contacts;
  const [step, setStep] = useState(0); // a new phone and a new email are confirmed one after the other
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { wait, startWait, clearWait } = useResendWait();

  const contact = contacts[step];
  const isPhone = contact.channel === 'phone';

  const finish = () => {
    setPendingChange(undefined);
    if (change.type === 'account') showToast({ title: 'Account details saved' });
    else {
      showToast({
        title: 'Alternate recovery',
        message: change.draft.id ? 'Successfully updated' : 'Successfully added now',
      });
    }
    router.dismissTo('/account');
  };

  const verify = async () => {
    if (code.length < CODE_LENGTH || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const { ok } =
        change.type === 'recovery'
          ? await confirmRecoveryPhone(change.draft, code)
          : await confirmContact(contact, code);
      setCode('');
      if (!ok) {
        setError('That code is not correct. Please try again.');
      } else if (step + 1 < contacts.length) {
        setStep(step + 1);
        clearWait();
        await requestCode(contacts[step + 1]);
      } else {
        finish();
        return;
      }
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
      await requestCode(contact);
    } catch {
      clearWait();
      setError('Could not send a new code. Please try again.');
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
        <Button title="Verify" onPress={verify} disabled={code.length < CODE_LENGTH} loading={submitting} />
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
