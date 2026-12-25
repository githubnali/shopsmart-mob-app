import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, typography } from '@/theme/tokens';

type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  /** Makes the confirm button red, for something that cannot be undone. */
  danger?: boolean;
  /** Shows a spinner and blocks closing while the action runs. */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** "Are you sure?" box in the middle of the screen. Tapping outside cancels. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { visible, title, message, confirmLabel, danger, loading, onConfirm, onCancel } = props;
  const cancel = () => {
    if (!loading) onCancel();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cancel}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={cancel}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={styles.box}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttons}>
            <Button title="Cancel" variant="outline" onPress={cancel} disabled={loading} style={styles.button} />
            <Button
              title={confirmLabel}
              variant={danger ? 'danger' : 'primary'}
              onPress={onConfirm}
              loading={loading}
              style={styles.button}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.screen,
    backgroundColor: 'rgba(23, 43, 51, 0.4)',
  },
  box: {
    width: '100%',
    maxWidth: 360,
    padding: spacing.screen,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  title: { ...typography.h2, textAlign: 'center' },
  message: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  button: { flex: 1, paddingHorizontal: spacing.sm },
});
