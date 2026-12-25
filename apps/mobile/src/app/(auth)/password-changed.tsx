import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme/tokens';

const BUTTON_AREA = 72; // button (44) plus the gap below it (28)

/** Password reset, last step: success message (screen FP-05). */
export default function PasswordChangedScreen() {
  const insets = useSafeAreaInsets();
  const bottom = BUTTON_AREA + insets.bottom;

  return (
    <View style={styles.screen}>
      {/* The same space above as the button takes below keeps the message in the middle of the screen. */}
      <View style={[styles.message, { paddingTop: bottom }]}>
        <Image source={require('@/assets/images/icons/check-circle.png')} style={styles.icon} />
        <Text style={styles.title} accessibilityRole="header">
          Password changed successfully
        </Text>
        <Text style={styles.text}>Great, your password has been changed. Now you can log in.</Text>
      </View>
      <View style={[styles.button, { height: bottom }]}>
        <Button title="Ok" onPress={() => router.dismissTo('/login')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing.screen },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 48, height: 48 },
  title: { ...typography.display, textAlign: 'center', maxWidth: 260, marginTop: 20 },
  text: {
    ...typography.body,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
    marginTop: 8,
  },
  button: { justifyContent: 'flex-start' },
});
