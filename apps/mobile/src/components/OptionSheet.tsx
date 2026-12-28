import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messageOf } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { RadioMark } from '@/components/ui/RadioCard';
import { colors, spacing, typography } from '@/theme/tokens';

type OptionSheetProps = {
  title: string;
  message: string;
  options: string[];
  confirmLabel: string;
  /** The sheet stays open, with a spinner, until this finishes. */
  onConfirm: (option: string) => Promise<void>;
  onClose: () => void;
};

/** Panel that slides up, asks for one choice and confirms it. Show it only while it is needed. */
export function OptionSheet({ title, message, options, confirmLabel, onConfirm, onClose }: OptionSheetProps) {
  const insets = useSafeAreaInsets();
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');

  const close = () => {
    if (!busy) onClose();
  };

  const confirm = async () => {
    setBusy(true);
    setFailed('');
    try {
      await onConfirm(choice);
    } catch (problem) {
      setFailed(messageOf(problem));
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.outside} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={typography.h2} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.message}>{message}</Text>
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            aria-checked={option === choice}
            onPress={() => setChoice(option)}
            style={styles.option}>
            <Text style={styles.label}>{option}</Text>
            <RadioMark selected={option === choice} />
          </Pressable>
        ))}
        {!!failed && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {failed}
          </Text>
        )}
        <Button title={confirmLabel} onPress={confirm} disabled={!choice} loading={busy} style={styles.button} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  outside: { flex: 1, backgroundColor: 'rgba(23, 43, 51, 0.4)' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.screen,
  },
  message: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs, marginBottom: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  label: { ...typography.body, fontSize: 16, lineHeight: 24 },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.sm },
  button: { marginTop: spacing.md },
});
