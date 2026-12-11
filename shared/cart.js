// Quantity rules for a cart line, shared by the shop UI, the server and the AI tools so all three agree.

export const MAX_PER_LINE = 20; // mirrors the Firestore rule

/** Most of this product one person may hold: the smaller of the per-line limit and what is in stock. */
export const maxQtyFor = (product) => (product ? Math.max(0, Math.min(MAX_PER_LINE, product.stock)) : 0);

/** New quantity after adding `delta`, clamped to what is allowed. `reason` explains a refusal to change. */
export function nextQty(current, delta, product) {
  const max = maxQtyFor(product);
  if (!product) return { qty: current, reason: "This product is no longer available." };
  if (max === 0) return { qty: current, reason: `${product.name} is out of stock.` };
  const qty = Math.min(Math.max(current + delta, 0), max);
  if (qty === current && delta > 0) {
    return { qty, reason: max < MAX_PER_LINE ? `Only ${max} of ${product.name} available.` : `You can order at most ${MAX_PER_LINE} of one product.` };
  }
  return { qty, reason: null };
}
