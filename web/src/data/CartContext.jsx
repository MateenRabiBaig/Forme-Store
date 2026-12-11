import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { useAuth } from "../auth/AuthContext.jsx";
import { getFirebase } from "../firebase.js";
import { fetchCart, updateCartLine } from "../lib/api.js";
import { joinCart } from "../lib/cart.js";
import { useCatalogue } from "./CatalogueContext.jsx";

export const CartContext = createContext(null);
export const useCart = () => {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside <CartProvider>");
  return value;
};

/** The API provides the cart data. Firestore notifications tell us when it changes. */
export function CartProvider({ children }) {
  const { user, role, getToken } = useAuth();
  const { bySku } = useCatalogue();
  const [state, setState] = useState({ lines: [], loading: role === "customer", error: "" });
  const queue = useRef(Promise.resolve());
  const queuedRefresh = useRef(null);

  const enqueue = useCallback((task) => {
    const next = queue.current.then(task);
    queue.current = next.catch(() => {});
    return next;
  }, []);

  const refresh = useCallback(() => {
    if (role !== "customer") return;
    if (queuedRefresh.current) return queuedRefresh.current;
    queuedRefresh.current = enqueue(async () => {
      try {
        const lines = await fetchCart(await getToken());
        setState({ lines, loading: false, error: "" });
      } catch (error) {
        setState((current) => ({ ...current, loading: false, error: error.message || "Could not load your cart." }));
      } finally {
        queuedRefresh.current = null;
      }
    });
    return queuedRefresh.current;
  }, [enqueue, getToken, role]);

  useEffect(() => {
    if (role !== "customer") return;
    refresh();
    const ref = collection(getFirebase().db, "users", user.uid, "cart");
    const startPolling = () => setInterval(refresh, 5000);
    let poll = startPolling();
    const unsubscribe = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache) {
          poll ??= startPolling();
        } else {
          clearInterval(poll);
          poll = null;
          refresh();
        }
      },
      () => { poll ??= startPolling(); }
    );
    return () => {
      unsubscribe();
      clearInterval(poll);
    };
  }, [user.uid, role, refresh]);

  const { lines, loading, error } = state;
  const cart = useMemo(() => joinCart(lines, bySku), [lines, bySku]);

  const change = useCallback((sku, delta) => {
    if (role !== "customer") return Promise.resolve({ ok: false, message: "The cart is available to customer accounts." });
    return enqueue(async () => {
      try {
        const line = await updateCartLine(await getToken(), sku, delta);
        setState((current) => {
          const lines = current.lines.filter((item) => item.sku !== sku);
          if (line.qty > 0) lines.push(line);
          return { ...current, lines };
        });
        return { ok: true };
      } catch (error) {
        return { ok: false, message: error.message || "Could not update your cart." };
      }
    });
  }, [enqueue, getToken, role]);

  const remove = useCallback((sku) => change(sku, null), [change]);

  const value = useMemo(() => ({
    cart, loading, error, refresh, change, remove,
    qtyOf: (sku) => lines.find((l) => l.sku === sku)?.qty ?? 0,
  }), [cart, lines, loading, error, refresh, change, remove]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
