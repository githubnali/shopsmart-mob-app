import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { PhoneField } from '@/components/ui/PhoneField';
import { TextField } from '@/components/ui/TextField';
import { renameRecoveryPhone, requestRecoveryCode } from '@/features/account/accountApi';
import { type RecoveryDraft, setPendingChange } from '@/features/account/pendingChange';
import { useUser } from '@/features/auth/session';
import { checkPhone } from '@/features/auth/validation';
import { colors, spacing, typography } from '@/theme/tokens';

/** Add a recovery phone (screen ACC-02), or change one when the link has its `id`. */
export default function RecoveryPhoneScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const user = useUser();
  const existing = user.recoveryPhones.find((p) => p.id === id);
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [leftPhone, setLeftPhone] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const phoneError = () => {
    if (phone === user.phone) return 'This is already your own number. Use a different one.';
    if (user.recoveryPhones.some((p) => p.phone === phone && p.id !== existing?.id)) {
      return 'You have already added this number';
    }
    return checkPhone(phone);
  };
  const problem = phoneError();
  const cleanName = name.trim();
  const changed = !existing || phone !== existing.phone || cleanName !== existing.name;
  const canSubmit = !problem && !!cleanName && changed;

  const submit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (existing && phone === existing.phone) {
        await renameRecoveryPhone(existing.id, cleanName);
        showToast({ title: 'Alternate recovery', message: 'Successfully updated' });
        router.dismissTo('/account');
        return;
      }
      const draft: RecoveryDraft = { id: existing?.id, name: cleanName, phone };
      setPendingChange({ type: 'recovery', draft, challengeId: await requestRecoveryCode(draft) });
      router.push('/account/verify');
    } catch (problem) {
      setError(messageOf(problem));
    }
    setSubmitting(false);
  };

  return (
    <FormScreen
      header={
        <ScreenHeader
          title={existing ? 'Edit recovery phone' : 'Add alternate recovery phone'}
          fallback="/account"
        />
      }
      footer={
        <View style={styles.footer}>
          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Button title={existing ? 'Save' : 'Add'} onPress={submit} disabled={!canSubmit} loading={submitting} />
        </View>
      }>
      <View style={styles.fields}>
        <PhoneField
          label="Phone"
          value={phone}
          onChange={setPhone}
          onBlur={() => setLeftPhone(true)}
          error={leftPhone && phone ? problem : undefined}
          suggestOwn={false}
        />
        <TextField
          label="Name"
          placeholder="Whose number is this?"
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoComplete="off"
          autoCapitalize="words"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 25, paddingTop: 17 },
  footer: { gap: spacing.sm },
  error: { ...typography.caption, color: colors.danger, textAlign: 'center' },
});
