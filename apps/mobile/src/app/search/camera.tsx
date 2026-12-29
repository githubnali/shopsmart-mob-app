import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messageOf } from '@/api/client';
import { showToast } from '@/components/Toast';
import { IconButton } from '@/components/ui/IconButton';
import type { Product } from '@/features/catalog/catalog';
import { MatchesSheet } from '@/features/search/MatchesSheet';
import { Scanner } from '@/features/search/Scanner';
import { findMatches } from '@/features/search/visualSearch';
import { colors, radius, spacing, typography } from '@/theme/tokens';

/** Search with a photo from the camera or gallery (screens VS-02 and VS-03). */
export default function CameraSearchScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const [permission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string>();
  const [matches, setMatches] = useState<Product[]>();

  const canUseCamera = !!permission?.granted && !broken;
  const failed = (problem: unknown) => showToast({ title: 'No search done', message: messageOf(problem), tone: 'error' });

  const close = () => (router.canGoBack() ? router.back() : router.replace('/search'));

  /** Back to the live camera. */
  const restart = () => {
    setPhoto(undefined);
    setMatches(undefined);
    setReady(false);
  };

  const searchWith = async (uri: string) => {
    setPhoto(uri);
    setFlash(false);
    setMatches(await findMatches(uri));
  };

  const takePhoto = async () => {
    if (busy || !camera.current) return;
    setBusy(true);
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.8 });
      await searchWith(picture.uri);
    } catch (problem) {
      restart();
      failed(problem);
    }
    setBusy(false);
  };

  const pickPhoto = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled) await searchWith(result.assets[0].uri);
    } catch (problem) {
      restart();
      failed(problem);
    }
    setBusy(false);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Your photo"
          draggable={false} // in a browser, the mouse would drag the photo instead of the results panel
        />
      ) : canUseCamera && focused ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          enableTorch={flash}
          onCameraReady={() => setReady(true)}
          onMountError={() => setBroken(true)}
        />
      ) : null}
      <View style={styles.shade} pointerEvents="none" />

      {(canUseCamera || photo) && <Scanner />}
      {!canUseCamera && !photo && (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>The camera is not available</Text>
          <Text style={styles.noticeText}>Tap Gallery to search with a photo you already have.</Text>
        </View>
      )}

      <View style={[styles.top, { top: insets.top }]}>
        {canUseCamera ? (
          <IconButton
            icon={require('@/assets/images/icons/flash.png')}
            label={flash ? 'Turn light off' : 'Turn light on'}
            color={flash ? colors.tipBg : colors.onPrimary}
            onPress={() => setFlash(!flash)}
          />
        ) : (
          <View />
        )}
        <IconButton
          icon={require('@/assets/images/icons/close.png')}
          label="Close camera"
          color={colors.onPrimary}
          onPress={close}
        />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom }]}>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gallery"
            disabled={busy}
            hitSlop={12}
            onPress={pickPhoto}
            style={({ pressed }) => [styles.gallery, pressed && styles.pressed]}>
            <Image
              source={require('@/assets/images/icons/gallery.png')}
              style={styles.icon}
              tintColor={colors.onPrimary}
            />
          </Pressable>
          <Text style={styles.label}>Gallery</Text>
        </View>
        <View style={styles.middle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take a photo and search"
            accessibilityState={{ disabled: busy || !ready }}
            disabled={busy || !ready || !canUseCamera}
            onPress={takePhoto}
            style={({ pressed }) => [styles.ring, !canUseCamera && styles.off, pressed && styles.pressed]}>
            <View style={styles.shutter}>
              {photo && busy ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Image
                  source={require('@/assets/images/icons/search.png')}
                  style={styles.icon}
                  tintColor={colors.primary}
                />
              )}
            </View>
          </Pressable>
          <Text style={styles.label} accessibilityLiveRegion="polite">
            {photo && busy ? 'Searching…' : 'Search'}
          </Text>
        </View>
        <View style={styles.side} />
      </View>

      {matches && (
        <>
          <View style={styles.dim} pointerEvents="none" />
          <MatchesSheet products={matches} onSeeAll={() => router.push('/search/matches')} onClose={restart} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: '#1D2A30',
  },
  pressed: { opacity: 0.7 },
  icon: { width: 24, height: 24 },
  // Darkens the top and bottom, so the white buttons stay readable on a bright picture.
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(to bottom, rgba(23, 43, 51, 0.75), rgba(23, 43, 51, 0) 22%, rgba(23, 43, 51, 0) 60%, rgba(23, 43, 51, 0.85))',
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(75, 101, 112, 0.35)' },

  notice: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  noticeTitle: { ...typography.h2, color: colors.onPrimary, textAlign: 'center' },
  noticeText: { ...typography.body, color: colors.border, textAlign: 'center', marginTop: spacing.sm },

  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingTop: 1,
  },

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  side: { flex: 1, alignItems: 'center', paddingTop: 17 },
  middle: { alignItems: 'center', paddingBottom: 4 },
  gallery: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 74,
    height: 74,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.4 },
  shutter: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Lighter than the design, whose grey is hard to read here.
  label: { ...typography.body, color: colors.border, marginTop: 7 },
});
