import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { RequestItem, RequestMark, RequestStatusText } from '@/features/orders/OrderCard';
import { backHow, keepItem, useOrders } from '@/features/orders/orders';
import { OrdersGate } from '@/features/orders/OrdersGate';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { formatDayAndTime } from '@/utils/date';
import { money } from '@/utils/money';

const instructions = [
  {
    title: 'Pack the Item Securely',
    text: 'Place the item in its original packaging if available, or use a secure box to prevent damage during transit.',
  },
  {
    title: 'Include All Accessories',
    text: 'Ensure all accessories, manuals, and any additional parts that came with the item are included.',
  },
];

/** How far an exchange is (screen EXC-01). Returns use the same page with their own words. */
export default function RequestScreen() {
  return (
    <OrdersGate title="Exchange or return" fallback="/orders">
      <Request />
    </OrdersGate>
  );
}

function Request() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useOrders().find((item) => item.id === id);
  const request = order?.request;
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);

  if (!order || !request) {
    return (
      <FormScreen header={<ScreenHeader title="Exchange or return" fallback="/orders" />}>
        <EmptyState title="Request not found" message="Open Your orders to see your exchanges and returns." />
      </FormScreen>
    );
  }

  const isExchange = request.type === 'EXCHANGE';
  const name = isExchange ? 'Exchange' : 'Return';
  const when = formatDayAndTime(request.expectedAt);
  const { status } = request;
  const beforePickup = status === 'REQUESTED' || status === 'PICKUP';
  // A return has no date after the pickup, and nothing has one when it is over.
  const estimate = isExchange
    ? (beforePickup || status === 'RECEIVED' || status === 'SENT') && `Estimated delivery on ${when}`
    : beforePickup && `Estimated pickup on ${when}`;
  const title =
    status === 'FINISHED'
      ? `Your ${name} is Finished`
      : status === 'REJECTED'
        ? `Your ${name} was not Accepted`
        : `Your ${name} Request is Confirmed`;

  const stop = async () => {
    setStopping(true);
    try {
      await keepItem(id);
      showToast({ title: `${name} stopped`, message: 'You keep your item.' });
      if (router.canGoBack()) router.back();
      else router.replace('/orders');
    } catch (problem) {
      setAsking(false);
      setStopping(false);
      showToast({ title: `${name} not stopped`, message: messageOf(problem), tone: 'error' });
    }
  };

  return (
    <FormScreen header={<ScreenHeader title={name} fallback="/orders" />}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.number}>
        Order <Text style={styles.bold}>#{order.number}</Text>
      </Text>
      {!!estimate && <Text style={styles.estimate}>{estimate}</Text>}

      <View style={[styles.card, styles.item]}>
        <RequestItem order={order} />
      </View>

      <View style={[styles.card, styles.status]}>
        <RequestMark status={status} />
        <View style={styles.statusText}>
          <RequestStatusText request={request} />
          {!!estimate && <Text style={styles.statusEstimate}>{estimate}</Text>}
          {isExchange && <Text style={styles.newSize}>New size: {request.newSize}</Text>}
          {!isExchange && beforePickup && (
            <Text style={styles.newSize}>After checking it, we give you {money(request.refund)} back {backHow(request.paidOnline)}.</Text>
          )}
        </View>
      </View>

      {beforePickup && (
        <>
          <View style={styles.instructions}>
            <Image source={require('@/assets/images/icons/info-filled.png')} style={styles.info} tintColor={colors.link} />
            <Text style={styles.instructionsText}>Instructions</Text>
          </View>

          <View style={styles.guide}>
            <View style={styles.guideTop}>
              <Text style={styles.guideTitle} accessibilityRole="header">
                How to Prepare Your Item for {name}
              </Text>
            </View>
            <View style={styles.steps}>
              {instructions.map((item, index) => (
                <View key={item.title} style={styles.step}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>{index + 1}</Text>
                  </View>
                  <View style={styles.stepText}>
                    <Text style={styles.stepTitle}>{item.title}</Text>
                    <Text style={styles.stepDetail}>{item.text}</Text>
                  </View>
                </View>
              ))}
            </View>
            <Image source={require('@/assets/images/checkout/bulb.png')} style={styles.bulb} />
          </View>
        </>
      )}

      {status === 'REQUESTED' && (
        <Button
          title={`Stop this ${name.toLowerCase()}`}
          variant="outline"
          onPress={() => setAsking(true)}
          style={styles.stop}
        />
      )}
      <ConfirmDialog
        visible={asking}
        title={`Stop this ${name.toLowerCase()}?`}
        message="You keep your item, and we do not come to pick it up."
        confirmLabel="Stop"
        loading={stopping}
        onConfirm={stop}
        onCancel={() => setAsking(false)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 19 },
  number: { ...typography.body, color: colors.textSecondary, marginTop: 4 },
  bold: { fontFamily: fonts.semibold },
  estimate: { ...typography.body, color: colors.textSecondary, marginTop: 6 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 15 },
  item: { marginTop: 12 },
  status: { flexDirection: 'row', gap: 11, marginTop: 16 },
  statusText: { flex: 1, gap: 6, paddingBottom: 3 },
  statusEstimate: { ...typography.body, fontFamily: fonts.semibold, color: colors.textSecondary },
  newSize: { ...typography.caption, lineHeight: 18 },

  stop: { marginTop: 16 },
  instructions: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 1, marginTop: 21 },
  info: { width: 24, height: 24, margin: -4 }, // the picture has an empty edge
  instructionsText: { ...typography.body, color: colors.textSecondary },
  guide: { marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  guideTop: {
    minHeight: 91,
    justifyContent: 'center',
    margin: -1, // covers the border
    marginBottom: 0,
    paddingLeft: 20,
    paddingRight: 110, // room for the bulb
    paddingVertical: 14,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    backgroundColor: colors.tipBg,
  },
  guideTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26, color: colors.textPrimary },
  bulb: { position: 'absolute', top: 28, right: 11, width: 87, height: 87 },
  steps: { gap: 22, paddingHorizontal: 19, paddingTop: 20, paddingBottom: 20 },
  step: { flexDirection: 'row', gap: 13 },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { ...typography.body, fontFamily: fonts.semibold, color: colors.onPrimary },
  stepText: { flex: 1, paddingTop: 2 },
  stepTitle: { ...typography.body, fontFamily: fonts.semibold },
  stepDetail: { ...typography.caption, lineHeight: 18, marginTop: 5 },
});
