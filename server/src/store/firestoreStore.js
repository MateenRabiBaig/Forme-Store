// Firestore implementation of the shop's data interface, using the Admin SDK (which bypasses security rules,
// so every rule that matters is enforced in code here and in the domain functions).
import { planCheckout, CheckoutError } from "../domain/checkout.js";
import { changedCartQty } from "../domain/cart.js";
import { StoreError } from "./errors.js";

export function createFirestoreStore(admin) {
  const db = admin.firestore();
  const { FieldValue } = admin.firestore;
  const products = () => db.collection("products");
  const cart = (uid) => db.collection("users").doc(uid).collection("cart");

  return {
    async listProducts() {
      const snap = await products().orderBy("sku").get();
      return snap.docs.map((d) => ({ sku: d.id, ...d.data() }));
    },

    async getProduct(sku) {
      const snap = await products().doc(sku).get();
      return snap.exists ? { sku: snap.id, ...snap.data() } : null;
    },

    async getCart(uid) {
      const snap = await cart(uid).get();
      return snap.docs.map((d) => ({ sku: d.id, qty: d.data().qty }));
    },

    /**
     * Atomic: reads the cart and the products it refers to, checks stock, decrements stock, writes the order and
     * empties the cart, all in one transaction. If anyone else changes a product mid-way, Firestore retries it.
     */
    async placeOrder({ uid, email }) {
      return db.runTransaction(async (tx) => {
        const cartSnap = await tx.get(cart(uid));
        const lines = cartSnap.docs.map((d) => ({ sku: d.id, qty: d.data().qty }));
        if (lines.length === 0) throw new CheckoutError("empty", "Your cart is empty.");

        const productSnaps = await tx.getAll(...lines.map((l) => products().doc(l.sku)));
        const bySku = {};
        for (const snap of productSnaps) if (snap.exists) bySku[snap.id] = { sku: snap.id, ...snap.data() };

        const plan = planCheckout(lines, bySku); // throws CheckoutError; no writes have happened yet

        for (const { sku, newStock } of plan.stockUpdates) {
          tx.update(products().doc(sku), { stock: newStock, updatedAt: FieldValue.serverTimestamp() });
        }
        const orderRef = db.collection("orders").doc();
        tx.set(orderRef, {
          userId: uid, email: email ?? null, lines: plan.lines, total: plan.total,
          itemCount: plan.lines.reduce((n, l) => n + l.qty, 0),
          status: "placed", demo: true, createdAt: FieldValue.serverTimestamp(),
        });
        for (const doc of cartSnap.docs) tx.delete(doc.ref);
        return { orderId: orderRef.id, total: plan.total, lines: plan.lines };
      });
    },

    async listOrders(uid) {
      const snap = await db.collection("orders").where("userId", "==", uid).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async listAllOrders() {
      const snap = await db.collection("orders").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async setCartLine(uid, sku, qty) {
      const ref = cart(uid).doc(sku);
      if (qty > 0) await ref.set({ productId: sku, qty });
      else await ref.delete();
    },

    async changeCartLine(uid, sku, delta) {
      const ref = cart(uid).doc(sku);
      return db.runTransaction(async (tx) => {
        const current = (await tx.get(ref)).data()?.qty ?? 0;
        const product = delta > 0 ? (await tx.get(products().doc(sku))).data() : null;
        const qty = changedCartQty(current, delta, product);
        if (qty > 0) tx.set(ref, { productId: sku, qty });
        else tx.delete(ref);
        return qty;
      });
    },

    async clearCart(uid) {
      const snap = await cart(uid).get();
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
    },

    // Product writes check existence inside a transaction so two admins cannot silently overwrite each other.
    async createProduct(product) {
      const ref = products().doc(product.sku);
      await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) throw new StoreError("exists", `${product.sku} already exists.`);
        tx.set(ref, { ...product, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      });
      return { ...product };
    },

    async updateProduct(sku, fields) {
      const ref = products().doc(sku);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new StoreError("not_found", `${sku} does not exist.`);
        tx.update(ref, { ...fields, updatedAt: FieldValue.serverTimestamp() });
        return { ...snap.data(), ...fields, sku };
      });
    },

    async adjustStock(sku, delta) {
      const ref = products().doc(sku);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new StoreError("not_found", `${sku} does not exist.`);
        const before = snap.data().stock;
        const after = before + delta;
        if (after < 0 || after > 10_000) throw new StoreError("invalid", `Stock would become ${after}; it must stay between 0 and 10,000.`);
        tx.update(ref, { stock: after, updatedAt: FieldValue.serverTimestamp() });
        return { before, after };
      });
    },

    async deleteProduct(sku) {
      const ref = products().doc(sku);
      await db.runTransaction(async (tx) => {
        if (!(await tx.get(ref)).exists) throw new StoreError("not_found", `${sku} does not exist.`);
        tx.delete(ref);
      });
    },
  };
}
