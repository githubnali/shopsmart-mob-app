import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PickupText, RequestItem } from '@/features/orders/OrderCard';
import { useOrders } from '@/features/orders/orders';
import { StepMark } from '@/features/orders/StepMark';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { formatDayAndTime } from '@/utils/date';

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

/** A confirmed exchange (screen EXC-01). Returns use the same page with their own words. */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useOrders().find((item) => item.id === id);
  const request = order?.request;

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
  const estimate = isExchange ? `Estimated delivery on ${when}` : `Estimated pickup on ${when}`;

  return (
    <FormScreen header={<ScreenHeader title={name} fallback="/orders" />}>
      <Text style={styles.title} accessibilityRole="header">
        Your {name} Request is Confirmed
      </Text>
      <Text style={styles.number}>
        Order <Text style={styles.bold}>#{order.number}</Text>
      </Text>
      <Text style={styles.estimate}>{estimate}</Text>

      <View style={[styles.card, styles.item]}>
        <RequestItem order={order} />
      </View>

      <View style={[styles.card, styles.status]}>
        <StepMark state="current" />
        <View style={styles.statusText}>
          <PickupText />
          <Text style={styles.statusEstimate}>{estimate}</Text>
          {isExchange && <Text style={styles.newSize}>New size: {request.newSize}</Text>}
        </View>
      </View>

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
