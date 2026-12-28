import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { deleteRecoveryPhone, MAX_RECOVERY_PHONES } from '@/features/account/accountApi';
import type { RecoveryPhone } from '@/features/auth/session';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { formatPhone } from '@/utils/phone';

const openForm = (id?: string) => router.push({ pathname: '/account/recovery-phone', params: id ? { id } : {} });

/** Backup phone numbers on the Account screen: an invitation when there are none, otherwise the list. */
export function RecoveryPhones({ phones }: { phones: RecoveryPhone[] }) {
  const [toDelete, setToDelete] = useState<RecoveryPhone | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteRecoveryPhone(toDelete.id);
      showToast({ title: 'Recovery phone removed' });
    } catch (problem) {
      showToast({ title: 'Could not remove it', message: messageOf(problem), tone: 'error' });
    }
    setDeleting(false);
    setToDelete(null);
  };

  return (
    <>
      {phones.length === 0 ? (
        <View style={styles.invite}>
          <Text style={styles.heading} accessibilityRole="header">
            Add alternate recovery phone
          </Text>
          <Text style={styles.inviteText}>
            Use this when you don’t have access to your own phone number. It will help you recover your account.
          </Text>
          <Button title="Add now" variant="outline" size="small" onPress={() => openForm()} style={styles.addNow} />
        </View>
      ) : (
        <View style={styles.list}>
          <Text style={[styles.heading, styles.listHeading]} accessibilityRole="header">
            {phones.length < MAX_RECOVERY_PHONES ? 'Add alternate recovery phone' : 'Alternate recovery phones'}
          </Text>
          {phones.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.circle}>
                <Image
                  source={require('@/assets/images/icons/call.png')}
                  style={styles.phoneIcon}
                  tintColor={colors.primary}
                />
              </View>
              <View style={styles.details}>
                <Text style={typography.caption} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.number}>
                  +91 {formatPhone(item.phone)}
                </Text>
              </View>
              <IconButton
                icon={require('@/assets/images/icons/trash.png')}
                label={`Remove ${item.name}`}
                color={colors.delete}
                onPress={() => setToDelete(item)}
              />
              <IconButton
                icon={require('@/assets/images/icons/pencil.png')}
                label={`Edit ${item.name}`}
                onPress={() => openForm(item.id)}
              />
            </View>
          ))}
          {phones.length < MAX_RECOVERY_PHONES && (
            <Button
              title="Add another"
              variant="outline"
              size="small"
              icon={require('@/assets/images/icons/plus.png')}
              onPress={() => openForm()}
            />
          )}
        </View>
      )}

      <ConfirmDialog
        visible={!!toDelete}
        title="Remove recovery phone?"
        message={toDelete ? `+91 ${formatPhone(toDelete.phone)} will no longer help you recover your account.` : ''}
        confirmLabel="Remove"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  heading: { ...typography.button, color: colors.textPrimary },
  invite: {
    marginTop: 23,
    paddingHorizontal: spacing.screen,
    paddingTop: 23,
    paddingBottom: spacing.screen,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  inviteText: { ...typography.body, lineHeight: 22, color: colors.textSecondary, marginTop: spacing.md },
  addNow: { marginTop: 9, borderColor: colors.dotInactive },
  list: { marginTop: 26, gap: spacing.md },
  listHeading: { marginBottom: spacing.xxs },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    minHeight: 82,
    paddingLeft: 19,
    paddingRight: 18,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  circle: {
    width: 40,
    height: 40,
    marginRight: -11, // the text sits closer to the circle than the icons do
    borderRadius: radius.pill,
    backgroundColor: colors.neutralBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneIcon: { width: 24, height: 24 },
  details: { flex: 1 },
  number: { ...typography.body, fontSize: 16, lineHeight: 24 },
});
