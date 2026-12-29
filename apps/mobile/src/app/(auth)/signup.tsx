import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInputInstance, View } from 'react-native';

import { messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { PromptLink } from '@/components/ui/PromptLink';
import { TextField } from '@/components/ui/TextField';
import { AuthHeader } from '@/features/auth/AuthHeader';
import { signUp } from '@/features/auth/authApi';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { TermsLinks } from '@/features/auth/TermsLinks';
import { checkEmail, checkFullName, checkPassword } from '@/features/auth/validation';
import { colors, typography } from '@/theme/tokens';
import { formatPhone } from '@/utils/phone';

type Field = 'fullName' | 'email' | 'password';

/** Sign-up form (screens AUTH-01..03). On success it opens the code screen. `phoneToken` proves the phone number. */
export default function SignupScreen() {
  const { phone, phoneToken } = useLocalSearchParams<{ phone?: string; phoneToken?: string }>();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  // An error only appears after the user has left that field, not while they first type.
  const [visited, setVisited] = useState<Partial<Record<Field, boolean>>>({});
  const [termsError, setTermsError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const errors = {
    fullName: checkFullName(fullName),
    email: checkEmail(email),
    password: checkPassword(password),
  };
  const fieldsValid = !errors.fullName && !errors.email && !errors.password;
  const shownError = (field: Field) => (visited[field] ? errors[field] : undefined);
  const leave = (field: Field) => setVisited((v) => ({ ...v, [field]: true }));

  const submit = async () => {
    if (!fieldsValid || submitting) return;
    if (!agreed) {
      setTermsError('Please tick the box to agree before you continue');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const { challengeId } = await signUp({ fullName: fullName.trim(), email: email.trim(), password, phoneToken });
      router.push({ pathname: '/verify', params: { email: email.trim(), challengeId } });
    } catch (error) {
      setSubmitError(messageOf(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormScreen
      header={<AuthHeader title="Get started" />}
      footer={
        <View style={styles.footer}>
          {!!submitError && <Text style={styles.error}>{submitError}</Text>}
          <Button title="Create account" onPress={submit} disabled={!fieldsValid} loading={submitting} />
          <PromptLink prompt="Already have an account?" link="Sign in" onPress={() => router.replace('/login')} />
        </View>
      }>
      {phone && phoneToken ? (
        <Text style={styles.confirmed}>
          Your number +91 {formatPhone(phone)} is confirmed. It has no account yet, so tell us a little more.
        </Text>
      ) : (
        <SocialButtons action="Signup" />
      )}

      <View style={styles.fields}>
        <TextField
          label="Full name"
          placeholder="Enter your full name"
          value={fullName}
          onChangeText={setFullName}
          onBlur={() => leave('fullName')}
          error={shownError('fullName')}
          autoComplete="name"
          autoCapitalize="words"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
        <TextField
          ref={emailRef}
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
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          placeholder="Enter password"
          value={password}
          onChangeText={setPassword}
          onBlur={() => leave('password')}
          error={shownError('password')}
          secureTextEntry
          autoComplete="new-password"
          autoCapitalize="none"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>

      <Checkbox
        checked={agreed}
        onChange={(checked) => {
          setAgreed(checked);
          setTermsError('');
        }}
        label="I agree to the user agreement and privacy policy"
        invalid={!!termsError}>
        <Text style={styles.terms}>
          By clicking this you agree to the user <TermsLinks />
        </Text>
        {!!termsError && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {termsError}
          </Text>
        )}
      </Checkbox>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 21, marginBottom: 20 },
  terms: { ...typography.body, color: colors.textMuted },
  confirmed: { ...typography.body, color: colors.textSecondary, marginTop: 12, marginBottom: 20 },
  error: { ...typography.caption, color: colors.danger, marginTop: 4 },
  footer: { gap: 17 },
});
