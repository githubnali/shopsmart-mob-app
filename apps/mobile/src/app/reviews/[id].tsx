import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { Stars } from '@/components/ui/Stars';
import { type Product, useCatalog } from '@/features/catalog/catalog';
import { useOrders } from '@/features/orders/orders';
import { loadReviews, type ProductReviews, useReviews } from '@/features/reviews/reviews';
import { colors, fonts, spacing, typography } from '@/theme/tokens';
import { formatDate } from '@/utils/date';

/** What buyers think of a product. No design: made in the same style. */
export default function ReviewsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getProduct } = useCatalog();
  const product = getProduct(id);

  if (!product) {
    return (
      <FormScreen header={<ScreenHeader title="Reviews" />}>
        <EmptyState title="Product not found" message="It may no longer be for sale." />
      </FormScreen>
    );
  }
  return <Loaded product={product} />;
}

function Loaded({ product }: { product: Product }) {
  const { value, problem } = useReviews(product.id);
  if (value) return <Reviews product={product} reviews={value} />;
  return (
    <FormScreen header={<ScreenHeader title="Reviews" />}>
      {problem ? (
        <EmptyState
          title="The reviews did not open"
          message={problem}
          action={{ title: 'Try again', onPress: () => void loadReviews(product.id) }}
        />
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.primary} />
        </View>
      )}
    </FormScreen>
  );
}

function Reviews({ product, reviews }: { product: Product; reviews: ProductReviews }) {
  const { rating, mine, others } = reviews;
  // Only people who received the product can review it.
  const bought = useOrders().some((order) => order.productId === product.id && order.status === 'DELIVERED');
  const texts = [...(mine ? [mine] : []), ...others].filter((review) => review.text);

  return (
    <FormScreen
      header={
        <ScreenHeader title="Reviews" fallback={{ pathname: '/product/[id]', params: { id: product.id } }} />
      }
      footer={
        bought && (
          <Button
            title={mine ? 'Edit your review' : 'Write a review'}
            onPress={() => router.push({ pathname: '/reviews/write/[id]', params: { id: product.id } })}
          />
        )
      }>
      {mine?.hidden && (
        <Text style={styles.hidden}>The shop does not show your review to others. You can edit or delete it.</Text>
      )}
      {rating ? (
        <>
          <Text style={styles.product}>{product.title}</Text>
          <View style={styles.summary}>
            <View style={styles.average}>
              <Text style={styles.score}>{rating.score}</Text>
              <Stars value={rating.score} />
              <Text style={styles.count}>
                {rating.count} {rating.count === 1 ? 'rating' : 'ratings'}
              </Text>
            </View>
            <View style={styles.bars}>
              {rating.spread.map((number, index) => (
                <View
                  key={index}
                  style={styles.barRow}
                  accessible
                  accessibilityLabel={`${5 - index} stars: ${number}`}>
                  <Text style={styles.barLabel}>{5 - index}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${(number / rating.count) * 100}%` }]} />
                  </View>
                  <Text style={styles.barCount}>{number}</Text>
                </View>
              ))}
            </View>
          </View>

          {texts.length > 0 && (
            <Text style={styles.heading} accessibilityRole="header">
              Latest reviews
            </Text>
          )}
          {texts.map((review) => (
            <View key={review.id} style={styles.review}>
              <View style={styles.reviewTop}>
                <Text style={styles.name}>{review.id === mine?.id ? `${review.name} (you)` : review.name}</Text>
                <Text style={styles.date}>{formatDate(review.at)}</Text>
              </View>
              <Stars value={review.stars} />
              <Text style={styles.text}>{review.text}</Text>
            </View>
          ))}
        </>
      ) : (
        <EmptyState title="No reviews yet" message="People who buy this product can review it." />
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center' },
  hidden: { ...typography.caption, color: colors.danger, marginTop: spacing.md },
  product: { ...typography.body, color: colors.textMuted, marginTop: spacing.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.md },
  average: { alignItems: 'center' },
  score: { ...typography.display, fontSize: 40, lineHeight: 48 },
  count: { ...typography.caption, color: colors.textMuted, marginTop: 6 },
  bars: { flex: 1, gap: 5 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  barLabel: { ...typography.caption, width: 9 },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.track },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.success },
  barCount: { ...typography.caption, width: 24, textAlign: 'right', color: colors.textMuted },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.textPrimary, marginTop: 28 },
  review: { gap: 5, paddingVertical: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  name: { ...typography.body, fontFamily: fonts.semibold, flexShrink: 1 },
  date: { ...typography.caption, lineHeight: 20, color: colors.textMuted },
  text: { ...typography.body, lineHeight: 22, color: colors.textSecondary },
});
