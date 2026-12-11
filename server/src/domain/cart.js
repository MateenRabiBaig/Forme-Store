import { MAX_PER_LINE, maxQtyFor } from "../../../shared/cart.js";
import { StoreError } from "../store/errors.js";

export function changedCartQty(current, delta, product) {
  if (delta < 0) return Math.max(0, current + delta);
  if (!product) throw new StoreError("not_found", "This product is no longer available.");
  const max = maxQtyFor(product);
  if (max === 0) throw new StoreError("invalid", `${product.name} is out of stock.`);
  if (current + delta > max) {
    const room = Math.max(0, max - current);
    throw new StoreError("invalid",
      `Cannot add ${delta} of ${product.name}: ${room === 0 ? "no more can be added" : `only ${room} more can be added`} ` +
      `(${current} already in the cart; limit ${max} = the smaller of stock ${product.stock} and ${MAX_PER_LINE} per product). Nothing was added.`);
  }
  return current + delta;
}
