import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { showToast } from '@/components/Toast';
import { type CartLine, loadCart, setQuantity } from '@/features/cart/cart';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** One product in the cart, with buttons for the quantity. `onRemove` is asked when it would become 0. */
export function CartRow({ line, onRemove }: { line: CartLine; onRemove: () => void }) {
  const { title, description, quantity, size, max, problem } = line;
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const change = async (next: number) => {
    if (started.current) return;
    started.current = true;
    setBusy(true);
    try {
      await setQuantity(line.id, next);
    } catch (error) {
      showToast({ title: 'Not changed', message: messageOf(error), tone: 'error' });
      void loadCart(); // the stock may have changed
    }
    started.current = false;
    setBusy(false);
  };

  // When we have fewer than they want, one tap goes down to what we have.
  const less = () => (quantity > 1 && max > 0 ? change(Math.min(quantity - 1, max)) : onRemove());

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${title}`}
        onPress={() => router.push({ pathname: '/product/[id]', params: { id: line.productId } })}>
        <Image source={line.image} style={styles.photo} />
      </Pressable>
      <View style={styles.details}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.description, problem && styles.problem]} numberOfLines={1}>
          {size && `Size ${size} · `}
          {problem === 'SOLD_OUT' ? 'Sold out' : problem === 'NOT_ENOUGH' ? `Only ${max} left` : description}
        </Text>
        <View style={styles.bottom}>
          <Text style={[styles.price, problem === 'SOLD_OUT' && styles.notCharged]}>{money(line.total)}</Text>
          <View style={styles.stepper}>
            <StepButton
              label={quantity > 1 && max > 0 ? `Fewer ${title}` : `Remove ${title}`}
              onPress={less}
            />
            {busy ? (
              <ActivityIndicator accessibilityLabel="Loading" size="small" color={colors.primary} style={styles.busy} />
            ) : (
              <Text style={styles.quantity} accessibilityLabel={`Quantity ${quantity}`}>
                {quantity}
              </Text>
            )}
            <StepButton
              plus
              label={`One more ${title}`}
              disabled={quantity >= max}
              onPress={() => change(quantity + 1)}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

type StepButtonProps = { label: string; plus?: boolean; disabled?: boolean; onPress: () => void };

function StepButton({ label, plus, disabled, onPress }: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [styles.step, disabled && styles.disabled, pressed && styles.pressed]}>
      <View style={styles.bar} />
      {plus && <View style={[styles.bar, styles.upright]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  photo: { width: 53, height: 68, borderRadius: radius.lg },
  details: { flex: 1, height: 68 },
  title: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  description: { ...typography.caption, lineHeight: 20, color: colors.textMuted },
  problem: { fontFamily: fonts.semibold, color: colors.danger },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 'auto' },
  price: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  notCharged: { color: colors.textMuted, textDecorationLine: 'line-through' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  quantity: { ...typography.body, fontSize: 16, lineHeight: 24, width: 34, textAlign: 'center' },
  busy: { width: 34, height: 24 },
  step: {
    width: 24,
    height: 24,
    borderWidth: 0.5,
    borderColor: colors.dotInactive,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  pressed: { backgroundColor: colors.selectedBg },
  bar: { position: 'absolute', width: 11, height: 1.5, borderRadius: 1, backgroundColor: colors.primary },
  upright: { transform: [{ rotate: '90deg' }] },
});
