import { Image, type ImageProps } from 'expo-image';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

type Tab = {
  label: string;
  icon: ImageProps['source'];
  /** Filled version, shown while the tab is open. */
  activeIcon?: ImageProps['source'];
  /** Opens this page over the main screens, instead of switching to a tab. */
  open?: () => void;
};

/** In the order they are shown. */
const tabs: Record<string, Tab> = {
  home: {
    label: 'Home',
    icon: require('@/assets/images/icons/home-outline.png'),
    activeIcon: require('@/assets/images/icons/home.png'),
  },
  orders: {
    label: 'Orders',
    icon: require('@/assets/images/icons/orders.png'),
    activeIcon: require('@/assets/images/icons/orders-filled.png'),
  },
  search: {
    label: 'Search',
    icon: require('@/assets/images/icons/search.png'),
    open: () => router.push('/search'),
  },
  cart: { label: 'Cart', icon: require('@/assets/images/icons/cart.png'), open: () => router.push('/cart') },
  profile: {
    label: 'Profile',
    icon: require('@/assets/images/icons/profile.png'),
    activeIcon: require('@/assets/images/icons/profile-filled.png'),
  },
};

/** The menu at the bottom of the main screens, with the round Search button in the middle. */
export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      <View style={styles.row}>
        {Object.entries(tabs).map(([name, tab]) => {
          const index = state.routes.findIndex((route) => route.name === name);
          const active = state.index === index;
          const color = active ? colors.primary : colors.textSecondary;

          const press = () => {
            if (tab.open) return tab.open();
            const route = state.routes[index];
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!active && !event.defaultPrevented) navigateToTab(route.key);
          };

          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              onPress={press}
              style={styles.tab}>
              {active && <View style={styles.activeLine} />}
              {name === 'search' ? (
                <View style={styles.searchButton}>
                  <Image source={tab.icon} style={styles.icon} tintColor={colors.onPrimary} />
                </View>
              ) : (
                <>
                  <Image
                    source={active ? (tab.activeIcon ?? tab.icon) : tab.icon}
                    style={styles.icon}
                    tintColor={color}
                  />
                  <Text style={[styles.label, { color }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {tab.label}
                  </Text>
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'center' },
  row: { flexDirection: 'row', width: '100%', maxWidth: 480, height: 67 },
  tab: { flex: 1, alignItems: 'center', paddingTop: 7 },
  activeLine: { position: 'absolute', top: -1, left: 0, right: 0, height: 2, backgroundColor: colors.primary },
  icon: { width: 24, height: 24 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, marginTop: 3 },
  searchButton: {
    width: 48,
    height: 48,
    marginTop: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
  },
});
