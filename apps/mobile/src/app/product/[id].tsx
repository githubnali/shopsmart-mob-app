import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { HeaderIcons } from '@/components/HeaderIcons';
import { ScreenHeader } from '@/components/ScreenHeader';
import { hideToast, showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { addToCart, useCartLines } from '@/features/cart/cart';
import { cartIdOf, getSizes, loadCatalog, type Product, useCatalog } from '@/features/catalog/catalog';
import { useReviews } from '@/features/reviews/reviews';
import { toggleWishlist, useWishlist } from '@/features/wishlist/wishlist';
import { colors, fonts, radius, spacing, typography } from '@/theme/tokens';
import { money } from '@/utils/money';

/** Product details (screen PDP-01). */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getProduct } = useCatalog();
  const product = getProduct(id);

  if (!product) {
    return (
      <FormScreen header={<ScreenHeader title="Product" />}>
        <EmptyState title="Product not found" message="It may no longer be for sale." />
      </FormScreen>
    );
  }
  return <ProductDetails product={product} />;
}

function ProductDetails({ product }: { product: Product }) {
  const sizes = getSizes(product);
  const liked = useWishlist().includes(product.id);
  const rating = useReviews(product.id).value?.rating;
  const lines = useCartLines();
  const [size, setSize] = useState<string>();
  const [showMore, setShowMore] = useState(false);
  const [sizeMissing, setSizeMissing] = useState(false);
  const [adding, setAdding] = useState(false);
  const started = useRef(false); // stops a quick double tap from adding two

  const needsSize = sizes.main.length > 0;
  const cartId = cartIdOf(product, size);
  const inCart = lines.some((line) => line.id === cartId);

  const add = async () => {
    if (!cartId) {
      setSizeMissing(true);
      return;
    }
    if (started.current) return;
    started.current = true;
    setAdding(true);
    try {
      await addToCart(cartId);
      showToast({ title: 'Added to cart', message: size ? `${product.title}, size ${size}` : product.title });
    } catch (problem) {
      showToast({ title: 'Not added to cart', message: messageOf(problem), tone: 'error' });
      void loadCatalog(true); // it may have just sold out
    }
    started.current = false;
    setAdding(false);
  };

  const openCart = () => {
    hideToast(); // it would cover the address in the cart
    router.push('/cart');
  };

  const share = async () => {
    try {
      await Share.share({ message: `${product.title}, ${money(product.price)} on Shopsmart` });
    } catch {
      showToast({ title: 'Sharing is not available here', tone: 'error' });
    }
  };

  return (
    <FormScreen
      header={<ScreenHeader title={product.title} align="left" right={<HeaderIcons />} />}
      footer={
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={liked ? 'Remove from wishlist' : 'Add to wishlist'}
            onPress={() => toggleWishlist(product.id)}
            style={({ pressed }) => [styles.heart, pressed && styles.pressed]}>
            <Image
              source={
                liked
                  ? require('@/assets/images/icons/heart-filled.png')
                  : require('@/assets/images/icons/heart.png')
              }
              style={styles.icon}
              tintColor={colors.primary}
            />
          </Pressable>
          <Button
            title={inCart ? 'Go to cart' : product.inStock ? 'Add to cart' : 'Sold out'}
            disabled={!inCart && !product.inStock}
            loading={adding}
            onPress={inCart ? openCart : add}
            style={styles.add}
          />
        </View>
      }>
      <View style={styles.brand}>
        <Text style={styles.brandText}>You are shopping from {product.brand}</Text>
      </View>

      <View style={styles.photos}>
        <Gallery photos={product.photos} title={product.title} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          hitSlop={8}
          onPress={share}
          style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
          <Image source={require('@/assets/images/icons/share.png')} style={styles.icon} tintColor={colors.primary} />
        </Pressable>
      </View>

      <View style={styles.details}>
        {rating ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push({ pathname: '/reviews/[id]', params: { id: product.id } })}
            style={styles.rating}>
            <Image
              source={require('@/assets/images/icons/star-filled.png')}
              style={styles.star}
              tintColor={colors.success}
            />
            <Text style={styles.ratingText}>
              {rating.score} · {rating.count === 1 ? 'See 1 review' : `See all ${rating.count} reviews`}
            </Text>
          </Pressable>
        ) : null}
        <Text style={typography.h1}>{product.title}</Text>
        <Text style={styles.description}>{product.description}</Text>
        <Text style={styles.price}>{money(product.price)}</Text>

        {needsSize && (
          <>
            <Text style={[styles.sizeHeading, sizeMissing && styles.missing]} accessibilityLiveRegion="polite">
              {sizeMissing ? 'PLEASE SELECT A SIZE' : 'SELECT SIZE'}
            </Text>
            <View style={styles.sizes}>
              {[...sizes.main, ...(showMore ? sizes.more : [])].map((item) => (
                <Chip
                  key={item.name}
                  title={item.name}
                  soldOut={!item.inStock}
                  selected={item.name === size}
                  onPress={() => {
                    setSize(item.name);
                    setSizeMissing(false);
                  }}
                  style={styles.size}
                />
              ))}
              {!showMore && sizes.more.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowMore(true)}
                  style={({ pressed }) => [styles.moreSizes, pressed && styles.pressed]}>
                  <Text style={typography.body}>More sizes</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>
    </FormScreen>
  );
}

/** Photos to swipe through, with a dot for each. */
function Gallery({ photos, title }: { photos: Product['image'][]; title: string }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);

  return (
    <View style={styles.gallery} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => width && setPage(Math.round(event.nativeEvent.contentOffset.x / width))}>
        {photos.map((photo, index) => (
          <Image
            key={index}
            source={photo}
            style={{ width, height: '100%' }}
            contentPosition="top"
            accessibilityLabel={`${title}, photo ${index + 1} of ${photos.length}`}
          />
        ))}
      </ScrollView>
      {photos.length > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {photos.map((_, index) => (
            <View key={index} style={[styles.dot, index === page && styles.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  icon: { width: 24, height: 24 },

  brand: { alignItems: 'center', marginTop: 15 },
  brandText: { ...typography.body, color: colors.primary },

  photos: { marginTop: 11, marginHorizontal: -spacing.screen },
  gallery: { aspectRatio: 375 / 326, backgroundColor: colors.surface },
  dots: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
    padding: 8,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.dotInactive },
  dotOn: { backgroundColor: colors.primary },
  share: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  details: { paddingTop: 20 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: -3, marginBottom: 12 },
  star: { width: 24, height: 24, marginVertical: -2 },
  ratingText: { ...typography.body, fontFamily: fonts.semibold, color: colors.success },
  description: { ...typography.body, lineHeight: 22, color: colors.textMuted, marginTop: 7 },
  price: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 9 },
  sizeHeading: { ...typography.caption, fontFamily: fonts.semibold, color: colors.textMuted, marginTop: 13 },
  missing: { color: colors.danger },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  size: { minWidth: 40, height: 34 },
  moreSizes: {
    height: 34,
    paddingHorizontal: 27,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },

  footer: { flexDirection: 'row', gap: 12 },
  heart: {
    width: 56,
    height: 44,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: { flex: 1 },
});
