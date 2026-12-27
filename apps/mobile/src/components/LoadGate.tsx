import { type Href, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { colors } from '@/theme/tokens';
import type { ServerStore } from '@/utils/serverStore';

type LoadGateProps = {
  /** What the page needs, such as the cart. */
  store: ServerStore;
  /** The page's title, for its header while loading. */
  title: string;
  fallback?: Href;
  /** "Your cart did not open" */
  failed: string;
  children: ReactNode;
};

/** Shows a page once its data is there, and gets the newest version each time the page opens. */
export function LoadGate({ store, title, fallback, failed, children }: LoadGateProps) {
  const { value, problem } = store.useState();

  useFocusEffect(
    useCallback(() => {
      void store.load();
    }, [store]),
  );

  if (value) return children;
  return (
    <FormScreen header={<ScreenHeader title={title} fallback={fallback} />}>
      {problem ? (
        <EmptyState title={failed} message={problem} action={{ title: 'Try again', onPress: () => void store.load() }} />
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.primary} />
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center' },
});
