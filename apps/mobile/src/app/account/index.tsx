import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { PhoneField } from '@/components/ui/PhoneField';
import { TextField } from '@/components/ui/TextField';
import { requestCode, saveName } from '@/features/account/accountApi';
import { type Contact, setPendingChange } from '@/features/account/pendingChange';
import { RecoveryPhones } from '@/features/account/RecoveryPhones';
import { useUser } from '@/features/auth/session';
import { checkEmail, checkFullName, checkPhone } from '@/features/auth/validation';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

type Field = 'phone' | 'fullName' | 'email';
/** An email can be up to this long. */
const MAX_EMAIL = 254;

/** Edit account (screens ACC-01 and ACC-04). A new phone or email is only saved after its code is entered. */
export default function AccountScreen() {
  const user = useUser();
  const [phone, setPhone] = useState(user.phone);
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [password, setPassword] = useState('');
  const [visited, setVisited] = useState<Partial<Record<Field, boolean>>>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const nameChanged = fullName.trim() !== user.fullName;
  const emailChanged = email.trim() !== user.email;
  // The email first, because a wrong password or an email that is taken is best shown here.
  const contacts: Contact[] = [];
  if (emailChanged) contacts.push({ channel: 'email', value: email.trim(), password });
  if (phone !== user.phone) contacts.push({ channel: 'phone', value: phone, password });

  const errors = {
    // Someone who signed up with an email may leave the phone empty.
    phone: phone || user.phone ? checkPhone(phone) : undefined,
    fullName: checkFullName(fullName),
    email: checkEmail(email),
  };
  const canSave =
    (nameChanged || contacts.length > 0) &&
    !errors.phone &&
    !errors.fullName &&
    !errors.email &&
    (contacts.length === 0 || !!password);
  const shownError = (field: Field) => (visited[field] ? errors[field] : undefined);
  const leave = (field: Field) => setVisited((v) => ({ ...v, [field]: true }));

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      if (nameChanged) await saveName(fullName.trim());
      if (contacts.length > 0) {
        const challengeId = await requestCode(contacts[0]);
        setPendingChange({ type: 'account', contacts, challengeId });
        setPassword('');
        router.push('/account/verify');
      } else {
        showToast({ title: 'Account details saved' });
      }
    } catch (problem) {
      setSaveError(messageOf(problem));
    }
    setSaving(false);
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Account" fallback="/profile" />}
      footer={
        <View style={styles.footer}>
          {!!saveError && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {saveError}
            </Text>
          )}
          <Button title="Save" onPress={save} disabled={!canSave} loading={saving} />
        </View>
      }>
      <View style={styles.fields}>
        <PhoneField
          label="Phone"
          value={phone}
          onChange={setPhone}
          onBlur={() => leave('phone')}
          error={shownError('phone')}
        />
        <TextField
          label="Full name"
          placeholder="Enter your full name"
          value={fullName}
          onChangeText={setFullName}
          onBlur={() => leave('fullName')}
          error={shownError('fullName')}
          autoComplete="name"
          autoCapitalize="words"
        />
        <TextField
          label="Email"
          placeholder="Enter email"
          value={email}
          onChangeText={setEmail}
          onBlur={() => leave('email')}
          error={shownError('email')}
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={MAX_EMAIL}
        />
        {contacts.length > 0 && (
          <View>
            <TextField
              label="Current password"
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              maxLength={128}
              autoComplete="current-password"
            />
            <Text style={styles.why}>We ask for this because your {emailChanged ? 'email' : 'phone number'} can be used to get into your account.</Text>
          </View>
        )}
      </View>
      <RecoveryPhones phones={user.recoveryPhones} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/account/delete')}
        style={({ pressed }) => [styles.delete, pressed && styles.pressed]}>
        <Text style={styles.deleteText}>Delete account</Text>
      </Pressable>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 25, paddingTop: 29 },
  why: { ...typography.caption, marginTop: spacing.xs },
  delete: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: spacing.xl },
  pressed: { opacity: 0.6 },
  deleteText: { ...typography.body, fontFamily: fonts.semibold, color: colors.dangerButton },
  footer: { gap: spacing.sm },
  error: { ...typography.caption, color: colors.danger, textAlign: 'center' },
});
