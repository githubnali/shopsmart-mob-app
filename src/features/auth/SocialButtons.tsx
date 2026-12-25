import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme/tokens';

/** The Google and Phone buttons with the "Or" line below them. Neither button is connected yet. */
export function SocialButtons({ action }: { action: 'Signup' | 'Login' }) {
  const [notice, setNotice] = useState('');

  return (
    <View>
      <View style={styles.buttons}>
        <Button
          title={`${action} with Google`}
          variant="google"
          icon={require('@/assets/images/icons/google.png')}
          onPress={() => setNotice(`${action} with Google is not connected yet.`)}
        />
        <Button
          title={`${action} with Phone`}
          variant="secondary"
          icon={require('@/assets/images/icons/phone.png')}
          onPress={() => setNotice(`${action} with Phone is not designed yet.`)}
        />
        {!!notice && (
          <Text style={styles.notice} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}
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
  notice: { ...typography.caption, textAlign: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', marginTop: 11, marginBottom: 12, paddingHorizontal: 4 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  or: { ...typography.body, fontSize: 16, lineHeight: 24, color: colors.textMuted, width: 99, textAlign: 'center' },
});
