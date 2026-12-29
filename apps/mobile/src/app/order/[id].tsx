import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { OptionSheet } from '@/components/OptionSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { cartIdOf, sizesInStock, useCatalog } from '@/features/catalog/catalog';
import { AddressText } from '@/features/checkout/AddressText';
import { ItemCard } from '@/features/orders/ItemCard';
import {
  backHow,
  bankTime,
  cancelOrder,
  type CancelReason,
  cancelReasons,
  canCancel,
  canSendBack,
  type Order,
  requestExchange,
  requestReturn,
  type ReturnReason,
  returnReasons,
  useOrders,
} from '@/features/orders/orders';
import { OrdersGate } from '@/features/orders/OrdersGate';
import { Timeline } from '@/features/orders/Timeline';
import { useReviews } from '@/features/reviews/reviews';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { formatDate, formatWeekday } from '@/utils/date';
import { money } from '@/utils/money';

/** Track one order (screen TRK-01), and cancel, exchange or return it. */
export default function TrackOrderScreen() {
  return (
    <OrdersGate title="Track order" fallback="/orders">
      <TrackOrder />
    </OrdersGate>
  );
}

function TrackOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getProduct } = useCatalog();
  const order = useOrders().find((item) => item.id === id);
  const product = order && getProduct(order.productId); // missing when it is no longer for sale
  const reviewed = !!useReviews(product?.id).value?.mine;
  const [sheet, setSheet] = useState<'cancel' | 'exchange' | 'return'>();

  if (!order) {
    return (
      <FormScreen header={<ScreenHeader title="Track order" fallback="/orders" />}>
        <EmptyState title="Order not found" message="Open Your orders to see all your orders." />
      </FormScreen>
    );
  }

  const otherSizes = product ? sizesInStock(product).filter((size) => size !== order.size) : [];
  const openRequest = () => router.push({ pathname: '/request/[id]', params: { id } });

  const cancel = async (reason: string) => {
    await cancelOrder(id, reason as CancelReason);
    setSheet(undefined);
  };
  const sendBack = async (send: Promise<void>) => {
    await send;
    setSheet(undefined);
    openRequest();
  };

  return (
    <FormScreen header={<ScreenHeader title="Track order" fallback="/orders" />}>
      <Text style={styles.title} accessibilityRole="header">
        {headline(order)}
      </Text>
      <Text style={styles.number}>
        Order <Text style={styles.bold}>#{order.number}</Text>
      </Text>
      {order.status !== 'CANCELLED' && (
        <Text style={styles.number}>
          {order.paidOnline ? 'Paid online: ' : order.status === 'DELIVERED' ? 'Paid in cash: ' : 'To pay in cash: '}
          <Text style={styles.bold}>{money(order.parcel.toPay)}</Text>
          {order.parcel.products > 1 && ` for all ${order.parcel.products} products in this order`}
        </Text>
      )}
      <View style={styles.item}>
        <ItemCard order={order} />
      </View>

      <Timeline order={order} />

      {order.status !== 'CANCELLED' && (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            {order.status === 'DELIVERED' ? 'Delivered to' : `Delivering to ${placeName(order.deliverTo.label)}`}
          </Text>
          <AddressText card title={order.deliverTo.title} lines={order.deliverTo.lines} />
        </>
      )}

      {product && order.status === 'DELIVERED' && (
        <Button
          title={reviewed ? 'Edit your review' : 'Review this product'}
          onPress={() => router.push({ pathname: '/reviews/write/[id]', params: { id: product.id } })}
          style={styles.action}
        />
      )}
      {canCancel(order) && (
        <Button title="Cancel order" variant="outline" onPress={() => setSheet('cancel')} style={styles.action} />
      )}
      {canSendBack(order) && (
        <View style={[styles.action, styles.actions]}>
          {otherSizes.length > 0 && (
            <Button title="Exchange" variant="outline" onPress={() => setSheet('exchange')} style={styles.half} />
          )}
          <Button title="Return" variant="outline" onPress={() => setSheet('return')} style={styles.half} />
        </View>
      )}
      {order.request && (
        <Button
          title={order.request.type === 'EXCHANGE' ? 'See exchange' : 'See return'}
          variant="outline"
          onPress={openRequest}
          style={styles.action}
        />
      )}

      {sheet === 'cancel' && (
        <OptionSheet
          title="Cancel this order?"
          message={
            (order.parcel.products > 1
              ? 'Tell us why. Only this product is cancelled. The rest of your order still comes.'
              : order.paidOnline
                ? 'Tell us why.'
                : 'Tell us why. You do not have to pay anything.') +
            (order.paidOnline ? ` We give the money back the same way you paid. ${bankTime}` : '')
          }
          options={Object.keys(cancelReasons)}
          confirmLabel="Cancel order"
          onConfirm={cancel}
          onClose={() => setSheet(undefined)}
        />
      )}
      {product && sheet === 'exchange' && (
        <OptionSheet
          title="Exchange for another size"
          message={`You have size ${order.size}. Which size do you want instead?`}
          options={otherSizes}
          confirmLabel="Request exchange"
          onConfirm={(size) => sendBack(requestExchange(id, cartIdOf(product, size)))}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'return' && (
        <OptionSheet
          title="Return this item?"
          message={`Tell us why. We pick it up from your delivery address. After checking it, we give you ${money(order.refund)} back ${backHow(order.paidOnline)}.`}
          options={Object.keys(returnReasons)}
          confirmLabel="Request return"
          onConfirm={(reason) => sendBack(requestReturn(id, reason as ReturnReason))}
          onClose={() => setSheet(undefined)}
        />
      )}
    </FormScreen>
  );
}

function headline(order: Order) {
  if (order.status === 'CANCELLED') return 'Order cancelled';
  const time = order.times.DELIVERED ?? order.arrivesAt;
  return `${order.times.DELIVERED ? 'Delivered' : 'Arriving'} on ${formatWeekday(time)} ${formatDate(time)}`;
}

/** "work", but a name such as "Anuj Dubey" keeps its capitals. */
const placeName = (label: string) => (label === 'Work' || label === 'Home' ? label.toLowerCase() : label);

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 19 },
  number: { ...typography.body, color: colors.textSecondary, marginTop: 4 },
  bold: { fontFamily: fonts.semibold },
  item: { marginTop: 16, marginBottom: 17 },
  heading: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.textPrimary,
    marginTop: 15,
    marginBottom: 11,
  },
  action: { marginTop: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
});
