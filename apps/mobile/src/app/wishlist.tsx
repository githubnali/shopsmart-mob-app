import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { LoadGate } from '@/components/LoadGate';
import { OptionSheet } from '@/components/OptionSheet';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { addToCart } from '@/features/cart/cart';
import { cartIdOf, loadCatalog, type Product, sizesInStock, useCatalog } from '@/features/catalog/catalog';
import { setWish, useWishlist, wishlistStore } from '@/features/wishlist/wishlist';
import { colors, fonts, radius, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Products marked with a heart. No design: made in the same style. */
export default function WishlistScreen() {
  return (
    <LoadGate store={wishlistStore} title="Wishlist" failed="Your wishlist did not open">
      <Wishlist />
    </LoadGate>
  );
}

function Wishlist() {
  const { getProduct } = useCatalog();
  const ids = useWishlist();
  const [choosing, setChoosing] = useState<Product>(); // the product that still needs a size
  const products = ids.flatMap((id) => getProduct(id) ?? []);

  const [moving, setMoving] = useState<string>(); // the product on its way to the cart

  const move = async (product: Product, size?: string) => {
    const cartId = cartIdOf(product, size);
    if (!cartId || moving) return;
    setMoving(product.id);
    try {
      await addToCart(cartId);
      void setWish(product.id, false);
      showToast({ title: 'Moved to cart', message: size ? `${product.title}, size ${size}` : product.title });
    } catch (problem) {
      showToast({ title: 'Not moved to cart', message: messageOf(problem), tone: 'error' });
      void loadCatalog(true); // it may have just sold out
    }
    setMoving(undefined);
  };

  return (
    <FormScreen header={<ScreenHeader title="Wishlist" />}>
      {products.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          message="Tap the heart on a product to keep it here."
          action={{ title: 'Start shopping', onPress: () => router.dismissTo('/home') }}
        />
      ) : (
        <>
          <Text style={styles.count}>
            {products.length} {products.length === 1 ? 'item' : 'items'} saved
          </Text>
          <View style={styles.grid}>
            {products.map((product) => (
              <View key={product.id} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${product.title}, ${money(product.price)}, ${product.brand}`}
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                  style={({ pressed }) => pressed && styles.pressed}>
                  <Image source={product.image} style={styles.photo} />
                  <Text style={styles.title} numberOfLines={1}>
                    {product.title}
                  </Text>
                  <Text style={styles.price}>{money(product.price)}</Text>
                </Pressable>
                <View style={styles.heart}>
                  <IconButton
                    icon={require('@/assets/images/icons/heart-filled.png')}
                    label={`Remove ${product.title} from wishlist`}
                    onPress={() => void setWish(product.id, false)}
                  />
                </View>
                <Button
                  title={product.inStock ? 'Move to cart' : 'Sold out'}
                  disabled={!product.inStock}
                  loading={moving === product.id}
                  variant="outline"
                  size="small"
                  onPress={() => (product.sizes.length > 0 ? setChoosing(product) : move(product))}
                />
              </View>
            ))}
          </View>
        </>
      )}

      {choosing && (
        <OptionSheet
          title="Choose a size"
          message={choosing.title}
          options={sizesInStock(choosing)}
          confirmLabel="Move to cart"
          onConfirm={async (size) => {
            await move(choosing, size);
            setChoosing(undefined);
          }}
          onClose={() => setChoosing(undefined)}
        />
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  count: { ...typography.body, color: colors.textMuted, marginTop: 13 },
  // Half the gap is on each side of every card, so a lone last card keeps its normal width.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -9.5, marginTop: 13, rowGap: 24 },
  cell: { width: '50%', paddingHorizontal: 9.5, gap: 9 },
  pressed: { opacity: 0.85 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius.lg, marginBottom: 10 },
  title: { ...typography.body, fontFamily: fonts.semibold, lineHeight: 22 },
  price: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: colors.textPrimary },
  heart: {
    position: 'absolute',
    top: 8,
    right: 17.5,
    padding: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
});
