import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { HeaderIcons } from '@/components/HeaderIcons';
import { OrderCard } from '@/features/orders/OrderCard';
import { type Order, useOrders } from '@/features/orders/orders';
import { OrdersGate } from '@/features/orders/OrdersGate';
import { colors, fonts, spacing, typography } from '@/theme/tokens';

type Section = { tab?: string; title: string; includes: (order: Order) => boolean };

/** In the order they appear under "All". Cancelled orders have no tab in the design, so they show only there. */
const sections: Section[] = [
  {
    tab: 'Placed',
    title: 'Placed orders',
    includes: (order) => order.status !== 'DELIVERED' && order.status !== 'CANCELLED',
  },
  { tab: 'Exchange', title: 'Exchange items', includes: (order) => order.request?.type === 'EXCHANGE' },
  { tab: 'Delivered', title: 'Delivered orders', includes: (order) => order.status === 'DELIVERED' && !order.request },
  { tab: 'Return', title: 'Return items', includes: (order) => order.request?.type === 'RETURN' },
  { title: 'Cancelled orders', includes: (order) => order.status === 'CANCELLED' },
];

const tabs = ['All', 'Placed', 'Delivered', 'Exchange', 'Return'];

/** Your orders (screens ORD-01 and RET-01). */
export default function OrdersScreen() {
  return (
    <OrdersGate title="Your orders">
      <Orders />
    </OrdersGate>
  );
}

function Orders() {
  const insets = useSafeAreaInsets();
  const orders = useOrders();
  const [tab, setTab] = useState('All');

  const visible = sections
    .filter((section) => tab === 'All' || section.tab === tab)
    .map((section) => ({ title: section.title, orders: orders.filter(section.includes) }))
    .filter((section) => section.orders.length > 0);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Your orders
        </Text>
        <HeaderIcons dots />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabs}
        contentContainerStyle={styles.tabsContent}
        accessibilityRole="tablist">
        {tabs.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            aria-selected={name === tab}
            hitSlop={{ left: 8, right: 8 }}
            onPress={() => setTab(name)}
            style={[styles.tab, name === tab && styles.activeTab]}>
            <Text style={[styles.tabText, name === tab && styles.activeText]}>{name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {visible.length === 0 ? (
        <EmptyState
          title={tab === 'All' ? 'No orders yet' : 'Nothing here'}
          message={tab === 'All' ? 'Your orders will show up here.' : `You have no orders under ${tab}.`}
          action={
            tab === 'All' ? { title: 'Start shopping', onPress: () => router.navigate('/home') } : undefined
          }
        />
      ) : (
        // A new key makes each tab start at its top.
        <ScrollView key={tab} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {visible.map((section) => (
            <View key={section.title}>
              <Text style={styles.sectionTitle} accessibilityRole="header">
                {section.title}
              </Text>
              <View style={styles.cards}>
                {section.orders.map((order) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingVertical: 8,
  },
  title: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary },
  tabs: { flexGrow: 0, flexShrink: 0 },
  tabsContent: { flexGrow: 1, gap: 20, paddingHorizontal: spacing.screen },
  tab: { height: 43, justifyContent: 'center', paddingBottom: 1, borderBottomWidth: 1, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: colors.primary },
  tabText: { ...typography.body, color: colors.textSecondary },
  activeText: { ...typography.button, color: colors.primary },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  sectionTitle: { ...typography.body, color: colors.textSecondary, marginTop: 20, marginBottom: 7 },
  cards: { gap: spacing.md },
});
