import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { enterApp } from '@/features/auth/enterApp';
import { logInWithGoogle } from '@/features/auth/google';
import { TermsLinks } from '@/features/auth/TermsLinks';
import { colors, spacing, typography } from '@/theme/tokens';

/** The Google and Phone buttons with the "Or" line below them. Both create an account for someone new. */
export function SocialButtons({ action }: { action: 'Signup' | 'Login' }) {
  const [notice, setNotice] = useState('');
  const [waiting, setWaiting] = useState(false);

  const google = async () => {
    setWaiting(true);
    setNotice('');
    try {
      if (await logInWithGoogle()) {
        enterApp();
        return;
      }
    } catch (problem) {
      setNotice(messageOf(problem));
    }
    setWaiting(false);
  };

  return (
    <View>
      <View style={styles.buttons}>
        <Button
          title={`${action} with Google`}
          variant="google"
          icon={require('@/assets/images/icons/google.png')}
          onPress={google}
          loading={waiting}
        />
        <Button
          title={`${action} with Phone`}
          variant="secondary"
          icon={require('@/assets/images/icons/phone.png')}
          onPress={() => router.push('/phone')}
        />
        {!!notice && (
          <Text style={styles.notice} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}
        <Text style={styles.terms}>
          By continuing with Google you agree to the user <TermsLinks />
        </Text>
      </View>

      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.or}>Or</Text>
        <View style={styles.line} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: spacing.md, paddingTop: spacing.md },
  notice: { ...typography.caption, color: colors.danger, textAlign: 'center' },
  terms: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', marginTop: 11, marginBottom: 12, paddingHorizontal: 4 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  or: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textMuted, width: 99, textAlign: 'center' },
});
