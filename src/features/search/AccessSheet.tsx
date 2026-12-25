import { useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { colors, radius, spacing, typography } from '@/theme/tokens';

type AccessSheetProps = {
  /** Continue to the camera page. A photo from the gallery works there even without the camera. */
  onAllowed: () => void;
  onClose: () => void;
};

/** Explains why the camera is needed, before the phone's own question appears (screen VS-01). */
export function AccessSheet({ onAllowed, onClose }: AccessSheetProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [refused, setRefused] = useState(false);

  // After a final "no", phones do not show their question again. It can only be changed in Settings.
  const blocked = permission?.status === 'denied' && !permission.canAskAgain;

  const allow = async () => {
    if (blocked) {
      Linking.openSettings().catch(() => {});
      return;
    }
    const answer = await requestPermission().catch(() => null);
    if (answer?.granted) onAllowed();
    else setRefused(true);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.outside} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.grip} />
        <View style={styles.header}>
          <Text style={styles.title}>Need access</Text>
          <IconButton
            icon={require('@/assets/images/icons/close.png')}
            label="Close"
            color={colors.textSecondary}
            onPress={onClose}
          />
        </View>
        <Image source={require('@/assets/images/search/collage.jpg')} style={styles.collage} />
        <Text style={styles.heading} accessibilityRole="header">
          Search products{'\n'}with any image
        </Text>
        <Text style={styles.text}>
          {refused || blocked
            ? 'The camera is turned off for Shopsmart. You can still search with a photo from your gallery.'
            : 'To search with your images in the gallery or by camera, allow access'}
        </Text>
        <View style={styles.buttons}>
          <Button
            title={blocked ? 'Open settings' : 'Allow access'}
            size="small"
            onPress={allow}
          />
          {(refused || blocked) && (
            <Button title="Use my gallery" variant="outline" size="small" onPress={onAllowed} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  outside: { flex: 1, backgroundColor: 'rgba(23, 43, 51, 0.3)' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    marginTop: -radius.lg,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.background,
  },
  grip: { alignSelf: 'center', width: 40, height: 4, marginTop: 12, borderRadius: 2, backgroundColor: colors.border },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingVertical: 8,
  },
  title: { ...typography.button, lineHeight: 24, color: colors.textPrimary },
  collage: { width: '100%', height: 212, marginTop: 4 },
  heading: { ...typography.h1, textAlign: 'center', marginTop: 21 },
  text: {
    ...typography.body,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
    alignSelf: 'center',
    maxWidth: 270,
    marginTop: 7,
  },
  buttons: { gap: spacing.sm, marginTop: 20, paddingHorizontal: spacing.screen },
});
