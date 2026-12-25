import { type Href, router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme/tokens';

type ComingSoonProps = {
  title: string;
  note: string;
  /** Set to false on the main tabs, where the bottom menu is used instead. */
  back?: boolean;
  /** Where "Back" goes when there is no earlier screen. */
  fallback?: Href;
};

/** Temporary placeholder for screens that are not built yet. */
export function ComingSoon({ title, note, back = true, fallback = '/onboarding' }: ComingSoonProps) {
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(fallback));

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>
        <Text style={typography.h1}>{title}</Text>
        <Text style={[typography.caption, styles.note]}>{note}</Text>
      </View>
      {back && <Button title="Back" variant="outline" onPress={goBack} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  note: { textAlign: 'center' },
});
