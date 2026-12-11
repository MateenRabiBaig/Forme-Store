// Pure cart logic (no Firebase), so it is easy to test. A cart line is only { sku, qty }:
// names and prices always come from the live product, never from what was stored in the cart.
// The quantity rules live in /shared so the shop, the server and the AI assistant agree.
export { MAX_PER_LINE, maxQtyFor, nextQty } from "../../../shared/cart.js";

/** Joins cart lines with live products. `problem` explains anything that would block checkout. */
export function joinCart(lines, productsBySku) {
  const items = lines
    .map(({ sku, qty }) => {
      const product = productsBySku[sku] ?? null;
      let problem = null;
      if (!product) problem = "No longer available";
      else if (product.stock === 0) problem = "Out of stock";
      else if (qty > product.stock) problem = `Only ${product.stock} left`;
      return { sku, qty, product, lineTotal: product ? product.price * qty : 0, problem };
    })
    .sort((a, b) => a.sku.localeCompare(b.sku));
  return {
    items,
    count: items.reduce((n, i) => n + i.qty, 0),
    total: items.reduce((sum, i) => sum + i.lineTotal, 0),
    hasProblems: items.some((i) => i.problem),
  };
}
