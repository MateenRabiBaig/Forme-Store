// Live check of the checkout transaction against a real Firestore project. It uses a throwaway user id, runs a
// real order and a real refused order, verifies the data, then puts everything back (stock restored, test order
// and test cart deleted). Dependencies are injected so the logic itself is unit-tested.
import { CheckoutError } from "./domain/checkout.js";

export async function runCheckoutCheck({ admin, store, sku = "AUD-001", qty = 2 }) {
  const db = admin.firestore();
  const uid = `check-${Date.now()}`;
  const results = [];
  const check = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });
  const productRef = db.collection("products").doc(sku);
  const cartLine = db.collection("users").doc(uid).collection("cart").doc(sku);

  const before = await productRef.get();
  if (!before.exists) throw new Error(`Product ${sku} not found. Run: npm run seed`);
  const original = before.data();
  if (original.stock < qty) throw new Error(`${sku} has only ${original.stock} in stock; run: npm run seed -- (to reset stock)`);

  let orderId = null;
  try {
    // 1. A normal order.
    await cartLine.set({ productId: sku, qty });
    const result = await store.placeOrder({ uid, email: "check@example.invalid" });
    orderId = result.orderId;
    check("order succeeds and the total uses the stored price", result.total === original.price * qty, `total ${result.total}`);
    const after = (await productRef.get()).data();
    check("stock is reduced by the quantity ordered", after.stock === original.stock - qty, `${original.stock} -> ${after.stock}`);
    check("the cart is emptied", (await store.getCart(uid)).length === 0);
    const order = (await db.collection("orders").doc(orderId).get()).data();
    check("the order is recorded for this user, marked as a demo",
      order?.userId === uid && order.status === "placed" && order.demo === true && order.lines?.[0]?.qty === qty);

    // 2. An order that must be refused: more than is in stock.
    await cartLine.set({ productId: sku, qty: after.stock + 1 });
    let refused = null;
    try { await store.placeOrder({ uid, email: null }); } catch (error) { refused = error; }
    check("asking for more than is in stock is refused", refused instanceof CheckoutError && refused.code === "conflict", refused?.message);
    const unchanged = (await productRef.get()).data();
    check("a refused order changes nothing (stock the same, cart kept)",
      unchanged.stock === after.stock && (await store.getCart(uid)).length === 1);
  } finally {
    // Put everything back, whatever happened above.
    await productRef.update({ stock: original.stock });
    if (orderId) await db.collection("orders").doc(orderId).delete();
    await cartLine.delete();
  }
  const restored = (await productRef.get()).data().stock === original.stock;
  check("test data cleaned up and stock restored", restored, `stock back to ${original.stock}`);
  return results;
}
