import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { type Order, orderSteps, requestText, type SendBack } from '@/features/orders/orders';
import { StepMark } from '@/features/orders/StepMark';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { formatDate, formatDayAndTime, formatTimeAndDay } from '@/utils/date';

/** One order in the list. Exchanges and returns show how far they are instead of the delivery. */
export function OrderCard({ order }: { order: Order }) {
  return order.request ? <RequestCard order={order} /> : <DeliveryCard order={order} />;
}

function DeliveryCard({ order }: { order: Order }) {
  const cancelled = order.status === 'CANCELLED';
  const step = order.status === 'CANCELLED' ? undefined : orderSteps[order.status];

  return (
    <View style={[styles.card, styles.padded]}>
      <View style={styles.top}>
        <Image source={order.image} style={styles.photo} contentPosition="top" />
        <View style={styles.topText}>
          <Text style={styles.name} numberOfLines={1}>
            {order.title}
          </Text>
          <Text style={styles.small}>Order placed on {formatDate(order.times.PLACED ?? order.arrivesAt)}</Text>
          <Text style={styles.small}>Quantity: {order.quantity}</Text>
        </View>
      </View>

      <View style={styles.status}>
        {cancelled ? (
          <Image source={require('@/assets/images/icons/info.png')} style={styles.info} tintColor={colors.danger} />
        ) : (
          <StepMark state="done" size={16} />
        )}
        <View style={styles.statusText}>
          <Text style={styles.statusTitle}>{step?.title ?? 'Order cancelled'}</Text>
          <Text style={styles.statusDetail}>{step?.text ?? 'This item will not be delivered.'}</Text>
          {order.status === 'DELIVERED' && order.times.DELIVERED ? (
            <Text style={styles.time}>{formatTimeAndDay(order.times.DELIVERED)}</Text>
          ) : (
            !cancelled && (
              <View style={styles.estimate}>
                <Image
                  source={require('@/assets/images/icons/truck.png')}
                  style={styles.truck}
                  tintColor={colors.iconMuted}
                />
                <Text style={styles.estimateText}>
                  Estimated delivery on {formatDayAndTime(order.arrivesAt)}
                </Text>
              </View>
            )
          )}
        </View>
      </View>

      <DetailsButton onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })} />
    </View>
  );
}

function RequestCard({ order }: { order: Order }) {
  if (!order.request) return null;
  const { status } = order.request;

  return (
    <View style={[styles.card, styles.requestCard]}>
      <View style={styles.requestTop}>
        <RequestItem order={order} />
      </View>
      <View style={styles.requestBottom}>
        <View style={styles.pickup}>
          <RequestMark status={status} />
          <RequestStatusText request={order.request} />
        </View>
        {(status === 'REQUESTED' || status === 'PICKUP') && (
          <View style={styles.note}>
            <Image
              source={require('@/assets/images/icons/info-filled.png')}
              style={styles.noteIcon}
              tintColor={colors.link}
            />
            <Text style={styles.noteText}>Pack the item properly</Text>
          </View>
        )}
        <DetailsButton onPress={() => router.push({ pathname: '/request/[id]', params: { id: order.id } })} />
      </View>
    </View>
  );
}

/** Photo, name and date of a product being sent back. */
export function RequestItem({ order }: { order: Order }) {
  if (!order.request) return null;

  return (
    <View style={styles.top}>
      <Image source={order.image} style={styles.requestPhoto} contentPosition="top" />
      <View style={styles.topText}>
        <Text style={styles.requestName} numberOfLines={1}>
          {order.title}
        </Text>
        <Text style={styles.requestDetail}>
          {order.request.type === 'EXCHANGE' ? 'Exchange' : 'Return'} initiated on {formatDate(order.request.at)}
        </Text>
        <Text style={styles.requestDetail}>Quantity: {order.quantity}</Text>
      </View>
    </View>
  );
}

/** A ring while it is busy, a tick when it is finished, a red sign when it was not accepted. */
export function RequestMark({ status }: { status: SendBack['status'] }) {
  if (status === 'REJECTED') {
    return <Image source={require('@/assets/images/icons/info.png')} style={styles.rejected} tintColor={colors.danger} />;
  }
  return <StepMark state={status === 'FINISHED' ? 'done' : 'current'} />;
}

export function RequestStatusText({ request }: { request: SendBack }) {
  const { title, text } = requestText(request);
  return (
    <View style={styles.pickupText}>
      <Text style={styles.pickupTitle}>{title}</Text>
      <Text style={styles.pickupDetail}>{text}</Text>
    </View>
  );
}

const DetailsButton = ({ onPress }: { onPress: () => void }) => (
  <Button title="See details" variant="outline" size="small" onPress={onPress} />
);

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  padded: { padding: 15, gap: 16 },
  top: { flexDirection: 'row', gap: 12 },
  topText: { flex: 1 },
  photo: { width: 45, height: 58, borderRadius: radius.sm },
  name: { ...typography.caption, fontFamily: fonts.semibold, lineHeight: 20, color: colors.textPrimary },
  small: { ...typography.caption, lineHeight: 20 },

  status: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'flex-start',
  },
  info: { width: 16, height: 16 },
  statusText: { flex: 1, marginTop: -1 },
  statusTitle: { ...typography.body, fontFamily: fonts.semibold, color: colors.textMuted },
  statusDetail: { ...typography.caption, lineHeight: 18, marginTop: 3 },
  time: { ...typography.caption, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: -4, marginTop: 5 },
  truck: { width: 24, height: 24, marginVertical: -2 },
  estimateText: { ...typography.caption, flex: 1, fontFamily: fonts.semibold },

  requestCard: { borderRadius: radius.md },
  requestTop: { padding: 15, borderBottomWidth: 1, borderBottomColor: colors.border },
  requestPhoto: { width: 51, height: 66, borderRadius: radius.sm },
  requestName: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  requestDetail: { ...typography.body, lineHeight: 22, color: colors.textSecondary },
  requestBottom: { padding: 15, gap: 16 },
  pickup: { flexDirection: 'row', gap: 11 },
  rejected: { width: 20, height: 20 },
  pickupText: { flex: 1, paddingTop: 2 },
  pickupTitle: { ...typography.body, fontFamily: fonts.semibold },
  pickupDetail: { ...typography.caption, lineHeight: 18, maxWidth: 240, marginTop: 5 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: radius.lg,
    backgroundColor: colors.warningBg,
  },
  noteIcon: { width: 24, height: 24, margin: -4 }, // the picture has an empty edge
  noteText: { ...typography.body, flex: 1 },
});
