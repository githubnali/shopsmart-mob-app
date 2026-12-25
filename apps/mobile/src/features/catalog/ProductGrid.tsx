import { StyleSheet, View } from 'react-native';

import type { Product } from '@/features/catalog/catalogData';
import { ProductGridCard } from '@/features/catalog/ProductCard';

/** Products side by side, in two separate columns, so a long title only pushes down the cards below it. */
export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <View style={styles.grid}>
      {[0, 1].map((column) => (
        <View key={column} style={styles.column}>
          {products
            .filter((_, index) => index % 2 === column)
            .map((product) => (
              <ProductGridCard key={product.id} product={product} />
            ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: 19 },
  column: { flex: 1, gap: 19 },
});
