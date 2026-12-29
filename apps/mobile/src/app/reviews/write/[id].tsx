import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { messageOf } from '@/api/client';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { StarPicker } from '@/components/ui/Stars';
import { TextArea } from '@/components/ui/TextArea';
import { useCatalog } from '@/features/catalog/catalog';
import { ItemCard } from '@/features/orders/ItemCard';
import { type Order, useOrders } from '@/features/orders/orders';
import { OrdersGate } from '@/features/orders/OrdersGate';
import { deleteReview, loadReviews, saveReview, useReviews } from '@/features/reviews/reviews';
import { colors, spacing, typography } from '@/theme/tokens';

/** Review a product that was delivered. No design: made in the same style. */
export default function WriteReviewScreen() {
  return (
    <OrdersGate title="Your review">
      <WriteReview />
    </OrdersGate>
  );
}

function WriteReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getProduct } = useCatalog();
  const product = getProduct(id);
  const order = useOrders().find((item) => item.productId === id && item.status === 'DELIVERED');
  const { value, problem } = useReviews(product?.id);

  if (!product || !order) {
    return (
      <FormScreen header={<ScreenHeader title="Your review" />}>
        <EmptyState title="You cannot review this yet" message="You can review a product after it is delivered." />
      </FormScreen>
    );
  }

  if (!value) {
    return (
      <FormScreen header={<ScreenHeader title="Your review" />}>
        {problem ? (
          <EmptyState
            title="Your review did not open"
            message={problem}
            action={{ title: 'Try again', onPress: () => void loadReviews(id) }}
          />
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.primary} />
          </View>
        )}
      </FormScreen>
    );
  }
  return <ReviewForm order={order} before={value.mine} />;
}

function ReviewForm({ order, before }: { order: Order; before?: { stars: number; text: string } }) {
  const id = order.productId;
  const [stars, setStars] = useState(before?.stars ?? 0);
  const [text, setText] = useState(before?.text ?? '');
  const [saving, setSaving] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/reviews/[id]', params: { id } });
  };

  const remove = async () => {
    setAskDelete(false);
    setSaving(true);
    try {
      await deleteReview(id);
      showToast({ title: 'Review deleted' });
      close();
    } catch (problem) {
      showToast({ title: 'Could not delete your review', message: messageOf(problem), tone: 'error' });
      setSaving(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveReview(id, stars, text);
      showToast({ title: before ? 'Review updated' : 'Thank you for your review' });
      close();
    } catch (problem) {
      showToast({ title: 'Could not save your review', message: messageOf(problem), tone: 'error' });
      setSaving(false);
    }
  };

  return (
    <FormScreen
      header={<ScreenHeader title="Your review" />}
      footer={
        <Button title={before ? 'Save changes' : 'Post review'} onPress={save} disabled={!stars} loading={saving} />
      }>
      <View style={styles.item}>
        <ItemCard order={order} />
      </View>
      <Text style={styles.question} accessibilityRole="header">
        How was it?
      </Text>
      <StarPicker value={stars} onChange={setStars} />
      <View style={styles.text}>
        <TextArea
          label="Tell others more (optional)"
          placeholder="What did you like? How does it fit?"
          value={text}
          onChangeText={setText}
          maxLength={500}
        />
        <Text style={styles.note}>Others see this with your first name and the first letter of your last name.</Text>
      </View>
      {before && (
        <Button title="Delete review" variant="outline" onPress={() => setAskDelete(true)} disabled={saving} style={styles.delete} />
      )}
      <ConfirmDialog
        visible={askDelete}
        title="Delete your review?"
        message="Your stars and your text will be gone."
        confirmLabel="Delete"
        onConfirm={remove}
        onCancel={() => setAskDelete(false)}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  item: { marginTop: spacing.lg },
  question: { ...typography.h2, textAlign: 'center', marginTop: spacing.xl, marginBottom: spacing.sm },
  text: { marginTop: spacing.xl },
  note: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  delete: { marginTop: spacing.xl },
  loading: { flex: 1, justifyContent: 'center' },
});
