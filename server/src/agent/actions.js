// Executes a pending action after the person pressed Confirm. Role is checked again here, at the moment of
// execution, and the underlying store/domain code re-validates everything (stock may have changed since).
import { CheckoutError } from "../domain/checkout.js";
import { StoreError } from "../store/errors.js";

const HANDLERS = {
  remove_product: {
    roles: ["admin"],
    async run({ pending, store }) {
      const product = await store.getProduct(pending.payload.sku);
      await store.deleteProduct(pending.payload.sku);
      return `Removed ${product?.name ?? pending.payload.sku} (${pending.payload.sku}) from the catalogue.`;
    },
  },
  place_order: {
    roles: ["customer"],
    async run({ store, user }) {
      const result = await store.placeOrder({ uid: user.uid, email: user.email });
      return `Order #${String(result.orderId).slice(0, 8).toUpperCase()} placed for ₹${result.total.toLocaleString("en-IN")}. This is a demo: no payment was taken.`;
    },
  },
};

export class ActionError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** @returns {Promise<string>} a sentence describing what was done. Throws ActionError with a user-safe message. */
export async function runPending({ pending, store, user }) {
  const handler = HANDLERS[pending.kind];
  if (!handler) throw new ActionError("unknown", "That action is no longer available.");
  if (!handler.roles.includes(user.role)) throw new ActionError("forbidden", "You do not have permission to do that.");
  try {
    return await handler.run({ pending, store, user });
  } catch (error) {
    if (error instanceof CheckoutError || error instanceof StoreError) throw new ActionError("failed", error.message);
    throw error;
  }
}
