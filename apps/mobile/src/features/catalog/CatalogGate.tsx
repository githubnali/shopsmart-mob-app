import { type ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { loadCatalog, useCatalogState } from '@/features/catalog/catalog';
import { colors } from '@/theme/tokens';

/** Shows a page once the products are there. Opening a page also gets newer prices and stock now and then. */
export function CatalogGate({ children }: { children: ReactNode }) {
  const { catalog, problem } = useCatalogState();

  useEffect(() => {
    void loadCatalog();
  }, []);

  if (catalog) return children;
  return (
    <View style={styles.screen}>
      {problem ? (
        <EmptyState
          title="The shop did not open"
          message={problem}
          action={{ title: 'Try again', onPress: () => void loadCatalog() }}
        />
      ) : (
        <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
});
