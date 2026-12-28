import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { FormScreen } from '@/components/FormScreen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { showToast } from '@/components/Toast';
import { Button } from '@/components/ui/Button';
import { StarPicker } from '@/components/ui/Stars';
import { TextArea } from '@/components/ui/TextArea';
import { useCatalog } from '@/features/catalog/catalog';
import { ItemCard } from '@/features/orders/ItemCard';
import { useOrders } from '@/features/orders/orders';
import { OrdersGate } from '@/features/orders/OrdersGate';
import { saveReview, useOwnReview } from '@/features/reviews/reviews';
import { spacing, typography } from '@/theme/tokens';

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
  const before = useOwnReview(id);
  const [stars, setStars] = useState(before?.stars ?? 0);
  const [text, setText] = useState(before?.text ?? '');
  const [saving, setSaving] = useState(false);

  if (!product || !order) {
    return (
      <FormScreen header={<ScreenHeader title="Your review" />}>
        <EmptyState title="You cannot review this yet" message="You can review a product after it is delivered." />
      </FormScreen>
    );
  }

  const save = async () => {
    setSaving(true);
    try {
      await saveReview(id, stars, text);
      showToast({ title: before ? 'Review updated' : 'Thank you for your review' });
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/reviews/[id]', params: { id } });
    } catch {
      showToast({ title: 'Could not save your review. Please try again.', tone: 'error' });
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
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  item: { marginTop: spacing.lg },
  question: { ...typography.h2, textAlign: 'center', marginTop: spacing.xl, marginBottom: spacing.sm },
  text: { marginTop: spacing.xl },
});
