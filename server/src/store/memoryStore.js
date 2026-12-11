// In-memory implementation of the shop's data interface. Used by tests (and handy for local experiments):
// the same domain code runs against it as against Firestore, so tests exercise real behaviour.
import { planCheckout } from "../domain/checkout.js";
import { changedCartQty } from "../domain/cart.js";
import { StoreError } from "./errors.js";

export function createMemoryStore({ products = [], carts = {} } = {}) {
  const productMap = new Map(products.map((p) => [p.sku, { ...p }]));
  const cartMap = new Map(Object.entries(carts).map(([uid, lines]) => [uid, lines.map((l) => ({ ...l }))]));
  const orders = [];
  let nextId = 1;

  return {
    async listProducts() { return [...productMap.values()].map((p) => ({ ...p })).sort((a, b) => a.sku.localeCompare(b.sku)); },
    async getProduct(sku) { const p = productMap.get(sku); return p ? { ...p } : null; },
    async getCart(uid) { return (cartMap.get(uid) ?? []).map((l) => ({ ...l })); },
    async placeOrder({ uid, email }) {
      const lines = cartMap.get(uid) ?? [];
      const plan = planCheckout(lines, Object.fromEntries(productMap)); // throws CheckoutError; nothing changed yet
      for (const { sku, newStock } of plan.stockUpdates) productMap.get(sku).stock = newStock;
      cartMap.set(uid, []);
      const order = {
        id: `order-${nextId++}`, userId: uid, email: email ?? null, lines: plan.lines, total: plan.total,
        itemCount: plan.lines.reduce((n, l) => n + l.qty, 0), status: "placed", demo: true, createdAt: new Date(),
      };
      orders.push(order);
      return { orderId: order.id, total: order.total, lines: order.lines };
    },
    async listOrders(uid) { return orders.filter((o) => o.userId === uid).map((o) => ({ ...o })); },
    async listAllOrders() { return orders.map((o) => ({ ...o })); },

    async setCartLine(uid, sku, qty) {
      const lines = (cartMap.get(uid) ?? []).filter((l) => l.sku !== sku);
      if (qty > 0) lines.push({ sku, qty });
      cartMap.set(uid, lines);
    },
    async changeCartLine(uid, sku, delta) {
      const lines = cartMap.get(uid) ?? [];
      const current = lines.find((line) => line.sku === sku)?.qty ?? 0;
      const qty = changedCartQty(current, delta, productMap.get(sku));
      const updated = lines.filter((line) => line.sku !== sku);
      if (qty > 0) updated.push({ sku, qty });
      cartMap.set(uid, updated);
      return qty;
    },
    async clearCart(uid) { cartMap.set(uid, []); },

    async createProduct(product) {
      if (productMap.has(product.sku)) throw new StoreError("exists", `${product.sku} already exists.`);
      productMap.set(product.sku, { ...product });
      return { ...product };
    },
    async updateProduct(sku, fields) {
      const current = productMap.get(sku);
      if (!current) throw new StoreError("not_found", `${sku} does not exist.`);
      productMap.set(sku, { ...current, ...fields, sku });
      return { ...productMap.get(sku) };
    },
    async adjustStock(sku, delta) {
      const current = productMap.get(sku);
      if (!current) throw new StoreError("not_found", `${sku} does not exist.`);
      const after = current.stock + delta;
      if (after < 0 || after > 10_000) throw new StoreError("invalid", `Stock would become ${after}; it must stay between 0 and 10,000.`);
      current.stock = after;
      return { before: after - delta, after };
    },
    async deleteProduct(sku) {
      if (!productMap.delete(sku)) throw new StoreError("not_found", `${sku} does not exist.`);
    },
  };
}
