import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInputInstance, View } from 'react-native';

import { ApiProblem, messageOf } from '@/api/client';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { PromptLink } from '@/components/ui/PromptLink';
import { TextField } from '@/components/ui/TextField';
import { AuthHeader } from '@/features/auth/AuthHeader';
import { logIn } from '@/features/auth/authApi';
import { enterApp } from '@/features/auth/enterApp';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { checkEmailOrPhone } from '@/features/auth/validation';
import { colors, typography } from '@/theme/tokens';

/** Login form (screens AUTH-10..12). */
export default function LoginScreen() {
  const [identifier, setIdentifier] = useState(''); // email or phone
  const [password, setPassword] = useState('');
  const [leftIdentifier, setLeftIdentifier] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const identifierError = checkEmailOrPhone(identifier);
  // Password rules are not checked here: the server decides whether it is right.
  const canSubmit = !identifierError && password.length > 0;

  const submit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await logIn(identifier.trim(), password);
      enterApp();
      return;
    } catch (problem) {
      if (problem instanceof ApiProblem && problem.code === 'EMAIL_NOT_VERIFIED') {
        // They signed up but never entered the code. The server has just sent a new one.
        const challengeId = String(problem.details.challengeId);
        router.push({ pathname: '/verify', params: { email: identifier.trim(), challengeId } });
      } else {
        setError(messageOf(problem));
      }
    }
    setSubmitting(false);
  };

  return (
    <FormScreen
      header={<AuthHeader title="Login" />}
      footer={
        <View style={styles.footer}>
          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Button title="Login" onPress={submit} disabled={!canSubmit} loading={submitting} />
          <PromptLink prompt="Don’t have an account?" link="Signup" onPress={() => router.replace('/signup')} />
        </View>
      }>
      <SocialButtons action="Login" />

      <View style={styles.fields}>
        <TextField
          label="Email or phone"
          placeholder="Enter email or phone"
          value={identifier}
          onChangeText={(text) => {
            setIdentifier(text);
            setError('');
          }}
          onBlur={() => setLeftIdentifier(true)}
          error={leftIdentifier && identifier ? identifierError : undefined}
          inputMode="email"
          autoComplete="username"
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
          onChangeText={(text) => {
            setPassword(text);
            setError('');
          }}
          secureTextEntry
          autoComplete="current-password"
          autoCapitalize="none"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>

      <PromptLink
        size="small"
        prompt="Having trouble logging in?"
        link="Click here"
        onPress={() => router.push('/forgot-password')}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 21, marginBottom: 13 },
  footer: { gap: 17 },
  error: { ...typography.caption, color: colors.danger, textAlign: 'center' },
});
