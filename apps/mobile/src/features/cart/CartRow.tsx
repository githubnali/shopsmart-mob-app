import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type CartLine, MAX_QUANTITY, setQuantity } from '@/features/cart/cart';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** One product in the cart, with buttons for the quantity. `onRemove` is asked when it would become 0. */
export function CartRow({ line, onRemove }: { line: CartLine; onRemove: () => void }) {
  const { product, quantity, size } = line;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${product.title}`}
        onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}>
        <Image source={product.image} style={styles.photo} />
      </Pressable>
      <View style={styles.details}>
        <Text style={styles.title} numberOfLines={1}>
          {product.title}
        </Text>
        <Text style={styles.description} numberOfLines={1}>
          {size ? `Size ${size} · ${product.description}` : product.description}
        </Text>
        <View style={styles.bottom}>
          <Text style={styles.price}>{money(product.price * quantity)}</Text>
          <View style={styles.stepper}>
            <StepButton
              label={quantity > 1 ? `One less ${product.title}` : `Remove ${product.title}`}
              onPress={() => (quantity > 1 ? setQuantity(line.id, quantity - 1) : onRemove())}
            />
            <Text style={styles.quantity} accessibilityLabel={`Quantity ${quantity}`}>
              {quantity}
            </Text>
            <StepButton
              plus
              label={`One more ${product.title}`}
              disabled={quantity >= MAX_QUANTITY}
              onPress={() => setQuantity(line.id, quantity + 1)}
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
  bottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 'auto' },
  price: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  quantity: { ...typography.body, fontSize: 16, lineHeight: 24, width: 34, textAlign: 'center' },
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
