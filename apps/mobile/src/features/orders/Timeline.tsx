import { StyleSheet, Text, View } from 'react-native';

import { type Order, orderSteps, stepOrder } from '@/features/orders/orders';
import { StepMark } from '@/features/orders/StepMark';
import { colors, typography } from '@/theme/tokens';
import { formatTimeAndDay } from '@/utils/date';

/** Steps from "Order placed" to "Order delivered". Steps still to come show grey bars instead of text. */
export function Timeline({ order }: { order: Order }) {
  const cancelled = order.status === 'CANCELLED';
  const steps = cancelled ? stepOrder.filter((step) => order.times[step]) : stepOrder;
  const current = steps.find((step) => !order.times[step]);

  return (
    <View>
      {steps.map((step, index) => {
        const time = order.times[step];
        const state = time ? 'done' : step === current ? 'current' : 'next';
        const { title, text } = orderSteps[step];

        return (
          <View key={step} style={styles.step}>
            <View style={styles.rail}>
              <StepMark state={state} />
              {index < steps.length - 1 && <View style={styles.line} />}
            </View>
            {state === 'next' ? (
              <View style={styles.bars} accessible accessibilityLabel={`${title}, not yet`}>
                <View style={[styles.bar, styles.wide]} />
                <View style={[styles.bar, styles.medium]} />
                <View style={styles.bar} />
              </View>
            ) : (
              <View style={styles.text}>
                <Text style={[styles.title, state === 'current' && styles.currentTitle]}>{title}</Text>
                <Text style={styles.detail}>{state === 'current' ? waitingText[step] : text}</Text>
                {time ? <Text style={styles.time}>{formatTimeAndDay(time)}</Text> : <View style={[styles.bar, styles.timeBar]} />}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** What the current step says before it is finished. */
const waitingText: Record<string, string> = {
  READY: 'We are getting your item ready',
  OUT_FOR_DELIVERY: 'Your package is waiting to leave the facility',
  DELIVERED: 'Your item will reach you soon',
};

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: 11 },
  rail: { width: 20, alignItems: 'center' },
  line: { flex: 1, width: 2, marginBottom: 2, backgroundColor: colors.neutralBg },
  text: { flex: 1, paddingBottom: 24 },
  title: { ...typography.button, lineHeight: 22, color: colors.textMuted },
  currentTitle: { color: colors.textPrimary },
  detail: { ...typography.body, lineHeight: 22, color: colors.textSecondary, marginTop: 3 },
  time: { ...typography.body, lineHeight: 22, color: colors.iconMuted, marginTop: 2 },
  bars: { flex: 1, gap: 8, paddingTop: 4, paddingBottom: 24 },
  bar: { width: 82, height: 14, borderRadius: 7, backgroundColor: colors.neutralBg },
  timeBar: { marginTop: 2, marginBottom: 2 },
  wide: { width: 210 },
  medium: { width: 154 },
});
