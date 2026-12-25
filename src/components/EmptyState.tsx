import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, spacing, typography } from '@/theme/tokens';

type EmptyStateProps = { title: string; message: string; action?: { title: string; onPress: () => void } };

/** Message in the middle of a page that has nothing to show. */
export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {action && <Button title={action.title} onPress={action.onPress} style={styles.button} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  title: { ...typography.h2, textAlign: 'center' },
  message: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  button: { minWidth: 200, marginTop: spacing.xl },
});
