import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { spacing } from '@/theme/tokens';

/** Back arrow at the top of a step. `fallback` is where it goes when there is no earlier screen. */
export function BackHeader({ fallback }: { fallback: Href }) {
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback));

  return (
    <View style={styles.header}>
      <IconButton icon={require('@/assets/images/icons/back.png')} label="Back" onPress={back} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.sm },
});
