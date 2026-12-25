import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { StarPicker } from '@/components/ui/Stars';
import { TextArea } from '@/components/ui/TextArea';
import { colors, spacing, typography } from '@/theme/tokens';

/**
 * Rate the app, opened from Profile. No design: made in the same style.
 * TEST STAND-IN: nothing is sent. Once the app is in the stores, open the store's own rating box here for
 * everyone. Apple and Google do not allow asking only happy people to rate there.
 */
export default function RateScreen() {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');

  const send = () => {
    showToast({ title: 'Thank you!', message: 'Your rating helps us make Shopsmart better.' });
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Rate our App" fallback="/profile" />}
      footer={<Button title="Send" onPress={send} disabled={!stars} />}>
      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">
          How do you like Shopsmart?
        </Text>
        <Text style={styles.text}>Tap a star to rate the app.</Text>
        <StarPicker value={stars} onChange={setStars} />
      </View>
      <TextArea
        label="Anything we can do better? (optional)"
        placeholder="Tell us what you think"
        value={text}
        onChangeText={setText}
        maxLength={500}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingTop: spacing.xxl, paddingBottom: spacing.xl },
  title: { ...typography.h2, textAlign: 'center' },
  text: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.lg },
});
