import { type ReactNode, useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/tokens';

type FormScreenProps = {
  /** Stays at the top. */
  header: ReactNode;
  /** Stays at the bottom, and moves up above the keyboard. Leave it out when there are no buttons. */
  footer?: ReactNode;
  /** Scrolls between the header and footer when it does not fit. */
  children: ReactNode;
  /** Draws a line above the footer, as in checkout. */
  divider?: boolean;
};

/** Page layout shared by forms: fixed header, scrolling middle, fixed buttons at the bottom. */
export function FormScreen({ header, footer, children, divider }: FormScreenProps) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={[styles.page, { paddingTop: insets.top }]}>
        {header}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, !footer && { paddingBottom: insets.bottom + spacing.lg }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}>
          {children}
        </ScrollView>
        {/* The keyboard already covers the phone's bottom bar, so no extra space is needed then. */}
        {!!footer && (
          <View
            style={[
              styles.footer,
              divider && styles.divider,
              { paddingBottom: keyboardOpen ? spacing.lg : insets.bottom + spacing.md },
            ]}>
            {footer}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center' },
  page: { flex: 1, width: '100%', maxWidth: 480 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.screen, paddingBottom: spacing.lg },
  footer: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
  divider: { paddingTop: 15, borderTopWidth: 1, borderTopColor: colors.border },
});
