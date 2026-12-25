import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { colors, spacing, typography } from '@/theme/tokens';

/** Title, tagline and close (X) button at the top of sign-up and login. */
export function AuthHeader({ title }: { title: string }) {
  const close = () => (router.canGoBack() ? router.back() : router.replace('/onboarding'));

  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Text style={typography.display} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.subtitle}>Online shopping made easy!</Text>
      </View>
      <IconButton icon={require('@/assets/images/icons/close.png')} label="Close" onPress={close} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingHorizontal: spacing.screen, paddingTop: 10, paddingBottom: 13 },
  text: { flex: 1 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: 5 },
});
