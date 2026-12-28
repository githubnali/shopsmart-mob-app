/**
 * Shares an amount out by weight, in whole cents. The parts always add up to exactly the amount:
 * 500 shared by [1, 1, 1] is [167, 167, 166].
 */
export function share(amount: number, weights: number[]): number[] {
  let weightLeft = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => {
    const part = weightLeft ? Math.round((amount * weight) / weightLeft) : 0;
    amount -= part;
    weightLeft -= weight;
    return part;
  });
}
