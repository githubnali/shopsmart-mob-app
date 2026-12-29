import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MenuSheet } from '@/components/MenuSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { refreshProfile } from '@/features/account/accountApi';
import { signOut } from '@/features/auth/authApi';
import { leaveApp } from '@/features/auth/enterApp';
import { useUser } from '@/features/auth/session';
import { addressStore, useAddresses } from '@/features/checkout/addresses';
import { paymentStore, usePaymentOptions } from '@/features/checkout/cards';
import { MenuRow } from '@/features/profile/MenuRow';
import { orderStore, useOrders } from '@/features/orders/orders';
import { CompactProfileHeader, ProfileHeader } from '@/features/profile/ProfileHeader';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

/** How far the page scrolls before the name in the large header is out of sight. */
const COLLAPSE_AT = 130;

/** "Work, Home +1" */
const shortList = (names: string[]) =>
  names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '');

/** Profile menu (screen PRF-01). */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const user = useUser();
  const orderCount = useOrders().length;
  const { addresses } = useAddresses();
  const cardCount = usePaymentOptions().value?.cards.length;
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshProfile();
      void addressStore.load();
      void orderStore.load();
      void paymentStore.load();
    }, []),
  );

  const openAccount = () => router.push('/account');

  const confirmSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setAskSignOut(false);
    leaveApp();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader
        title="Profile"
        right={
          <IconButton
            icon={require('@/assets/images/icons/more.png')}
            label="More options"
            onPress={() => setMenuOpen(true)}
          />
        }
      />

      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(event) => setCollapsed(event.nativeEvent.contentOffset.y >= COLLAPSE_AT)}>
          <ProfileHeader user={user} onEdit={openAccount} />

          <MenuRow icon={require('@/assets/images/icons/profile.png')} title="Account" onPress={openAccount} />
          <MenuRow
            icon={require('@/assets/images/icons/orders.png')}
            title="Orders"
            value={orderCount ? String(orderCount) : undefined}
            onPress={() => router.navigate('/orders')}
          />
          <MenuRow
            icon={require('@/assets/images/icons/address-book.png')}
            title="Delivery addresses"
            value={shortList(addresses.map((address) => address.label))}
            last
            onPress={() => router.push({ pathname: '/checkout/address', params: { from: 'profile' } })}
          />

          <Text style={styles.heading} accessibilityRole="header">
            SETTINGS
          </Text>
          <MenuRow
            icon={require('@/assets/images/icons/card.png')}
            title="Payment methods"
            value={cardCount ? String(cardCount) : undefined}
            onPress={() => router.push('/payment-methods')}
          />
          <MenuRow
            icon={require('@/assets/images/icons/bell.png')}
            title="Notifications"
            last
            onPress={() => router.push('/notifications')}
          />

          <Text style={styles.heading} accessibilityRole="header">
            APP
          </Text>
          <MenuRow
            icon={require('@/assets/images/icons/star.png')}
            title="Rate our App"
            onPress={() => router.push('/rate')}
          />
          <MenuRow
            icon={require('@/assets/images/icons/info.png')}
            title="About"
            onPress={() => router.push('/about')}
          />
          <MenuRow
            icon={require('@/assets/images/icons/power.png')}
            title="Signout"
            last
            onPress={() => setAskSignOut(true)}
          />

          <Text style={styles.version}>
            Version {Constants.expoConfig?.version}, {__DEV__ ? 'Test' : 'Live'}
          </Text>
        </ScrollView>

        {collapsed && (
          <View style={styles.compact}>
            <CompactProfileHeader user={user} onEdit={openAccount} />
          </View>
        )}
      </View>

      {menuOpen && (
        <MenuSheet
          onClose={() => setMenuOpen(false)}
          items={[
            {
              icon: require('@/assets/images/icons/pencil.png'),
              title: 'Edit profile',
              onPress: openAccount,
            },
            {
              icon: require('@/assets/images/icons/heart.png'),
              title: 'Wishlist',
              onPress: () => router.push('/wishlist'),
            },
            {
              icon: require('@/assets/images/icons/bell.png'),
              title: 'Messages from Shopsmart',
              onPress: () => router.push('/inbox'),
            },
          ]}
        />
      )}

      <ConfirmDialog
        visible={askSignOut}
        title="Sign out?"
        message="You will need to log in again to see your orders and saved details."
        confirmLabel="Sign out"
        loading={signingOut}
        onConfirm={confirmSignOut}
        onCancel={() => setAskSignOut(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  body: { flex: 1 },
  content: { paddingBottom: 36 },
  // Lies over the list, so the list does not jump when it appears.
  compact: { position: 'absolute', top: 0, left: 0, right: 0 },
  heading: {
    ...typography.caption,
    fontFamily: fonts.semibold,
    paddingHorizontal: spacing.screen,
    paddingTop: 24,
    paddingBottom: 11,
  },
  version: { ...typography.body, color: colors.textMuted, marginTop: 13, paddingHorizontal: spacing.screen },
});
