import { Image } from 'expo-image';
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

type Toast = { title: string; message?: string; tone?: 'success' | 'error' };

const VISIBLE_MS = 4000;

let current: Toast | null = null;
const listeners = new Set<() => void>();

const getToast = () => current;

function setToast(toast: Toast | null) {
  current = toast;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shows a short message near the top of whichever screen is open. It goes away by itself. */
export const showToast = (toast: Toast) => setToast(toast);

export const hideToast = () => setToast(null);

/** Draws the message. Placed once, in the root layout. */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toast = useSyncExternalStore(subscribe, getToast, getToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  const failed = toast.tone === 'error';

  return (
    <View style={[styles.position, { top: insets.top + 52 }]} pointerEvents="box-none">
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <Image
          source={
            failed
              ? require('@/assets/images/icons/info.png')
              : require('@/assets/images/icons/check-circle.png')
          }
          style={styles.icon}
          tintColor={failed ? colors.danger : colors.success}
        />
        <View style={styles.text}>
          <Text style={[styles.title, failed && styles.failed]}>{toast.title}</Text>
          {!!toast.message && <Text style={styles.message}>{toast.message}</Text>}
        </View>
        <IconButton
          icon={require('@/assets/images/icons/close.png')}
          label="Close message"
          color={colors.textSecondary}
          onPress={hideToast}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.screen },
  toast: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 440,
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.16)',
  },
  icon: { width: 24, height: 24 },
  text: { flex: 1, paddingTop: 2, gap: spacing.xs },
  title: { ...typography.body, fontFamily: fonts.semibold, color: colors.successText },
  failed: { color: colors.danger },
  message: typography.caption,
});
