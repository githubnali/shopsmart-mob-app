import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { useCatalog } from '@/features/catalog/catalog';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';

/** All categories. Tapping a group opens it and closes the others (screen CAT-01). */
export default function CategoriesScreen() {
  const insets = useSafeAreaInsets();
  const { menu } = useCatalog();
  const [openGroup, setOpenGroup] = useState<string | null>('mens'); // open in the design

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title="Categories" />
      <ScrollView
        contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + spacing.lg }}
        showsVerticalScrollIndicator={false}>
        {menu.map((group) => {
          const open = group.tag === openGroup;
          return (
            <View key={group.tag} style={styles.group}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                onPress={() => setOpenGroup(open ? null : group.tag)}
                style={[styles.groupRow, open && styles.groupRowOpen]}>
                <Text style={styles.groupName}>{group.name}</Text>
                <Image
                  source={require('@/assets/images/icons/chevron-down.png')}
                  style={[styles.arrow, open && styles.arrowOpen]}
                  tintColor={colors.textMuted}
                />
              </Pressable>
              {open && (
                <View style={styles.items}>
                  {group.items.map((item) => (
                    <Pressable
                      key={item.tag}
                      accessibilityRole="link"
                      onPress={() => router.push({ pathname: '/listing/[tag]', params: { tag: item.tag } })}
                      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
                      <Text style={styles.itemName}>{item.name}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  group: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: 8, paddingBottom: 7 },
  groupRow: {
    height: 48,
    marginLeft: 8,
    marginRight: 6,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupRowOpen: { backgroundColor: colors.selectedBg },
  groupName: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  arrow: { width: 24, height: 24 },
  arrowOpen: { transform: [{ rotate: '180deg' }] },
  items: { paddingTop: 4 },
  item: { height: 46, justifyContent: 'center', paddingHorizontal: spacing.screen },
  itemName: { ...typography.body, fontFamily: fonts.semibold },
  pressed: { opacity: 0.6 },
});
