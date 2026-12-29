import { useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showToast } from '@/components/Toast';
import { IconButton } from '@/components/ui/IconButton';
import { useCatalog } from '@/features/catalog/catalog';
import { CategoryRow } from '@/features/home/CategoryRow';
import { AccessSheet } from '@/features/search/AccessSheet';
import {
  clearRecentSearches,
  getSuggestions,
  type RecentSearch,
  rememberSearch,
  searchProducts,
  useRecentSearches,
} from '@/features/search/search';
import { showVisualMatches } from '@/features/search/visualSearch';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

/** Search (screen SRCH-01). */
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState('');
  const [askAccess, setAskAccess] = useState(false);
  const [permission] = useCameraPermissions();
  const recent = useRecentSearches();

  const catalog = useCatalog();
  const suggestions = getSuggestions(catalog, text);
  const rows: RecentSearch[] = suggestions.length > 0 ? suggestions.map((label) => ({ label })) : recent;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const search = (words: string) => {
    const query = words.trim();
    if (!query) return;
    rememberSearch({ label: query });
    router.push({ pathname: '/search/results', params: { q: query } });
  };

  const repeat = (item: RecentSearch) => {
    if (!item.matches) return search(item.label);
    showVisualMatches(item.matches);
    router.push('/search/matches');
  };

  const openCamera = () => {
    setAskAccess(false);
    router.push('/search/camera');
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 1 }]}>
      <View style={styles.header}>
        <View style={styles.box}>
          <Image
            source={require('@/assets/images/icons/search.png')}
            style={styles.icon}
            tintColor={colors.iconMuted}
          />
          <TextInput
            ref={input}
            accessibilityLabel="Search products"
            placeholder="Search"
            placeholderTextColor={colors.textMuted}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => search(text)}
            returnKeyType="search"
            autoCorrect={false}
            autoFocus
            maxLength={80}
            style={styles.input}
          />
          {text ? (
            <IconButton
              icon={require('@/assets/images/icons/close.png')}
              label="Clear text"
              color={colors.iconMuted}
              onPress={() => {
                setText('');
                input.current?.focus();
              }}
            />
          ) : (
            <IconButton
              icon={require('@/assets/images/icons/mic.png')}
              label="Search by voice"
              color={colors.iconMuted}
              onPress={() => {
                input.current?.focus();
                showToast({ title: 'Voice search is coming', message: 'Use the microphone on your keyboard for now.' });
              }}
            />
          )}
        </View>
        <IconButton
          icon={require('@/assets/images/icons/close.png')}
          label="Close search"
          color={colors.iconMuted}
          onPress={close}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          onPress={() => (permission?.granted ? openCamera() : setAskAccess(true))}
          style={({ pressed }) => [styles.smart, pressed && styles.pressed]}>
          <View style={styles.circle}>
            <Image
              source={require('@/assets/images/icons/camera.png')}
              style={styles.icon}
              tintColor={colors.primary}
            />
          </View>
          <View style={styles.smartText}>
            <Text style={styles.smartTitle}>Smart search</Text>
            <Text style={styles.smartDetail}>Search using an image or a real product</Text>
          </View>
        </Pressable>

        {rows.length > 0 && (
          <>
            <View style={styles.listHeader}>
              <Text style={styles.listTitle} accessibilityRole="header">
                {suggestions.length > 0 ? 'Suggestions' : 'Your recent searches'}
              </Text>
              {suggestions.length === 0 && (
                <Pressable accessibilityRole="button" hitSlop={12} onPress={clearRecentSearches}>
                  <Text style={styles.clear}>Clear all</Text>
                </Pressable>
              )}
            </View>
            <View style={styles.list}>
              {rows.map((item) => (
                <Pressable
                  key={item.photo ?? item.label}
                  accessibilityRole="button"
                  accessibilityLabel={`Search ${item.label}`}
                  onPress={() => repeat(item)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <Image
                    source={item.photo ? { uri: item.photo } : searchProducts(catalog, item.label)[0]?.image}
                    style={styles.photo}
                  />
                  <Text style={styles.rowText} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Image
                    source={
                      suggestions.length > 0
                        ? require('@/assets/images/icons/search.png')
                        : require('@/assets/images/icons/redo.png')
                    }
                    style={styles.icon}
                    tintColor={colors.iconMuted}
                  />
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Text style={styles.heading} accessibilityRole="header">
          Quick search by categories
        </Text>
        <CategoryRow coral />
      </ScrollView>

      {askAccess && <AccessSheet onAllowed={openCamera} onClose={() => setAskAccess(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  pressed: { opacity: 0.7 },
  icon: { width: 24, height: 24 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: spacing.screen,
    paddingRight: spacing.screen,
    paddingBottom: 12,
  },
  box: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.lg,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    padding: 0,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.textPrimary,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },

  smart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 67,
    marginHorizontal: spacing.screen,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.track,
  },
  circle: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderColor: colors.dotInactive,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smartText: { flex: 1 },
  smartTitle: { ...typography.button, lineHeight: 24, color: colors.textPrimary },
  smartDetail: { ...typography.caption, lineHeight: 20, color: colors.textMuted },

  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 13,
    marginBottom: 9,
    paddingHorizontal: spacing.screen,
  },
  listTitle: { ...typography.body, color: colors.textMuted },
  clear: { ...typography.body, color: colors.primary },
  list: { marginBottom: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, paddingHorizontal: spacing.screen },
  photo: { width: 32, height: 32, borderRadius: 4, backgroundColor: colors.border },
  rowText: { ...typography.body, flex: 1, fontSize: 16, lineHeight: 24, color: colors.textSecondary },
  heading: { ...typography.h2, marginTop: 14, paddingHorizontal: spacing.screen },
});
