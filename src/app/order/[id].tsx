import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { OptionSheet } from '@/components/OptionSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { getProduct, getSizes } from '@/features/catalog/catalogData';
import { AddressText } from '@/features/checkout/AddressText';
import { ItemCard } from '@/features/orders/ItemCard';
import {
  cancelOrder,
  canCancel,
  canSendBack,
  type Order,
  requestExchange,
  requestReturn,
  useOrders,
} from '@/features/orders/orders';
import { Timeline } from '@/features/orders/Timeline';
import { useOwnReview } from '@/features/reviews/reviews';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { formatDate, formatWeekday } from '@/utils/date';

const CANCEL_REASONS = ['I changed my mind', 'I found a better price', 'It takes too long', 'I ordered by mistake'];
const RETURN_REASONS = ['Does not fit', 'Not as described', 'Damaged or faulty', 'I changed my mind'];

/** Track one order (screen TRK-01), and cancel, exchange or return it. */
export default function TrackOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useOrders().find((item) => item.id === id);
  const product = order && getProduct(order.productId);
  const reviewed = !!useOwnReview(order?.productId ?? '');
  const [sheet, setSheet] = useState<'cancel' | 'exchange' | 'return'>();

  if (!order || !product) {
    return (
      <FormScreen header={<ScreenHeader title="Track order" fallback="/orders" />}>
        <EmptyState title="Order not found" message="Open Your orders to see all your orders." />
      </FormScreen>
    );
  }

  const sizes = getSizes(product);
  const otherSizes = [...sizes.main, ...sizes.more].filter((size) => size !== order.size);
  const openRequest = () => router.push({ pathname: '/request/[id]', params: { id } });

  const cancel = async (reason: string) => {
    await cancelOrder(id, reason);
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
      <View style={styles.item}>
        <ItemCard product={product} size={order.size} quantity={order.quantity} />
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

      {order.status === 'DELIVERED' && (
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
          message="Tell us why. Anything you paid goes back the way you paid it."
          options={CANCEL_REASONS}
          confirmLabel="Cancel order"
          onConfirm={cancel}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'exchange' && (
        <OptionSheet
          title="Exchange for another size"
          message={`You have size ${order.size}. Which size do you want instead?`}
          options={otherSizes}
          confirmLabel="Request exchange"
          onConfirm={(size) => sendBack(requestExchange(id, size))}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'return' && (
        <OptionSheet
          title="Return this item?"
          message="Tell us why. We will pick it up from your delivery address."
          options={RETURN_REASONS}
          confirmLabel="Request return"
          onConfirm={(reason) => sendBack(requestReturn(id, reason))}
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
