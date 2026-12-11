// Turning a cart into an order. This is a pure function (no database), so every rule is unit-tested, and the
// same code runs inside the Firestore transaction and in the in-memory store used by tests.
// Prices and names come from the PRODUCTS, never from the cart or the client: a cart line is only { sku, qty }.

import { MAX_PER_LINE } from "../../../shared/cart.js";

export const MAX_LINE_QTY = MAX_PER_LINE;
export const MAX_LINES = 50;

export class CheckoutError extends Error {
  /** code: "empty" (nothing to buy) or "conflict" (cart no longer matches what is in stock). */
  constructor(code, message, problems = []) {
    super(message);
    this.name = "CheckoutError";
    this.code = code;
    this.problems = problems;
  }
}

/**
 * @param {{sku:string, qty:number}[]} cartLines
 * @param {Record<string, {sku:string,name:string,price:number,stock:number}>} productsBySku
 * @returns {{ lines: {sku,name,price,qty}[], total: number, stockUpdates: {sku,newStock}[] }}
 * @throws {CheckoutError}
 */
export function planCheckout(cartLines, productsBySku) {
  if (!Array.isArray(cartLines) || cartLines.length === 0) throw new CheckoutError("empty", "Your cart is empty.");
  if (cartLines.length > MAX_LINES) throw new CheckoutError("conflict", `A cart can hold at most ${MAX_LINES} different products.`);

  const problems = [];
  const lines = [];
  const seen = new Set();
  for (const line of cartLines) {
    const product = productsBySku[line?.sku];
    if (seen.has(line?.sku)) { problems.push(`${line.sku} appears twice in the cart.`); continue; }
    seen.add(line?.sku);
    if (!product) { problems.push(`${line?.sku ?? "An item"} is no longer available.`); continue; }
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_LINE_QTY) {
      problems.push(`${product.name}: quantity must be between 1 and ${MAX_LINE_QTY}.`);
      continue;
    }
    if (product.stock < line.qty) {
      problems.push(product.stock === 0
        ? `${product.name} is out of stock.`
        : `${product.name}: only ${product.stock} left, but you have ${line.qty} in your cart.`);
      continue;
    }
    lines.push({ sku: product.sku, name: product.name, price: product.price, qty: line.qty });
  }
  if (problems.length) throw new CheckoutError("conflict", problems.join(" "), problems);

  return {
    lines,
    total: lines.reduce((sum, l) => sum + l.price * l.qty, 0),
    stockUpdates: lines.map((l) => ({ sku: l.sku, newStock: productsBySku[l.sku].stock - l.qty })),
  };
}
