import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { PromptLink } from '@/components/ui/PromptLink';
import { RadioMark } from '@/components/ui/RadioCard';
import { TextField } from '@/components/ui/TextField';
import { deleteAccount } from '@/features/account/accountApi';
import { leaveApp } from '@/features/auth/enterApp';
import { isOngoing, useOrders } from '@/features/orders/orders';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

const facts = [
  'Your name, email, phone numbers, addresses and saved cards are erased within 30 days.',
  'Your cart, wishlist, messages and coupons are lost.',
  'We keep records of past orders for as long as the law requires.',
];

const reasons = ['I no longer use Shopsmart', 'I have another account', 'I am worried about my privacy', 'Another reason'];

/**
 * Delete account, opened from Account. No design: made in the same style.
 * Apple and Google require it. The password proves that it is the owner who asks (PRD FR-11).
 */
export default function DeleteAccountScreen() {
  const ongoing = useOrders().filter(isOngoing).length;
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const ask = () => {
    if (password) setAsking(true);
  };

  const confirm = async () => {
    setDeleting(true);
    setError('');
    try {
      const { ok } = await deleteAccount(password, reason || undefined);
      if (ok) {
        setAsking(false);
        leaveApp();
        showToast({ title: 'Account deleted', message: 'Your details will be erased within 30 days.' });
        return;
      }
      setError('Incorrect password. Please try again.');
    } catch (problem) {
      setError(messageOf(problem));
    }
    setAsking(false);
    setDeleting(false);
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Delete account" fallback="/account" />}
      footer={
        <View style={styles.footer}>
          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Button title="Delete my account" variant="danger" onPress={ask} disabled={!password} />
        </View>
      }>
      <Text style={styles.title} accessibilityRole="header">
        This cannot be undone
      </Text>
      <View style={styles.facts}>
        {facts.map((fact) => (
          <View key={fact} style={styles.fact}>
            <View style={styles.dot} />
            <Text style={styles.factText}>{fact}</Text>
          </View>
        ))}
      </View>

      {ongoing > 0 && (
        <View style={styles.warning}>
          <Text style={styles.warningTitle}>
            {ongoing === 1 ? '1 order is not finished' : `${ongoing} orders are not finished`}
          </Text>
          <Text style={styles.warningText}>
            You will not be able to track, cancel or return anything in the app after deleting your account.
          </Text>
        </View>
      )}

      <Text style={styles.question}>Why are you leaving? (optional)</Text>
      {reasons.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          aria-checked={option === reason}
          // Tapping the picked one again clears it, because an answer is optional.
          onPress={() => setReason(option === reason ? '' : option)}
          style={styles.option}>
          <Text style={styles.optionText}>{option}</Text>
          <RadioMark selected={option === reason} />
        </Pressable>
      ))}

      <View style={styles.password}>
        <TextField
          label="Enter your password to continue"
          placeholder="Enter password"
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            setError('');
          }}
          secureTextEntry
          autoComplete="current-password"
          autoCapitalize="none"
          returnKeyType="done"
        />
      </View>
      <PromptLink
        size="small"
        prompt="Forgot your password?"
        link="Reset it"
        onPress={() => router.push('/forgot-password')}
      />

      <ConfirmDialog
        visible={asking}
        title="Delete your account?"
        message="Your account and everything in it will be gone for good."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={confirm}
        onCancel={() => setAsking(false)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: spacing.sm },
  error: { ...typography.caption, color: colors.danger, textAlign: 'center' },
  title: { ...typography.h2, marginTop: spacing.xl },
  facts: { gap: spacing.md, marginTop: spacing.md },
  fact: { flexDirection: 'row', gap: spacing.md },
  dot: { width: 6, height: 6, marginTop: 7, borderRadius: radius.pill, backgroundColor: colors.dotInactive },
  factText: { ...typography.body, flex: 1, color: colors.textSecondary },
  warning: { marginTop: spacing.screen, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.warningBg },
  warningTitle: { ...typography.body, fontFamily: fonts.semibold },
  warningText: { ...typography.body, color: colors.textSecondary, marginTop: spacing.xs },
  question: { ...typography.body, fontFamily: fonts.semibold, marginTop: spacing.xl, marginBottom: spacing.xs },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44 },
  optionText: { ...typography.body, flex: 1 },
  password: { marginTop: spacing.lg, marginBottom: spacing.md },
});
