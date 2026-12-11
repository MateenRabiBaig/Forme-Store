import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { getFirebase } from "../firebase.js";

export const CatalogueContext = createContext(null);
export const useCatalogue = () => {
  const value = useContext(CatalogueContext);
  if (!value) throw new Error("useCatalogue must be used inside <CatalogueProvider>");
  return value;
};

/** One live subscription to the products collection, shared by every page. */
export function CatalogueProvider({ children }) {
  const [state, setState] = useState({ products: [], loading: true, error: "" });

  useEffect(() => {
    const q = query(collection(getFirebase().db, "products"), orderBy("sku"));
    return onSnapshot(
      q,
      (snap) => setState({ products: snap.docs.map((d) => ({ id: d.id, ...d.data() })), loading: false, error: "" }),
      (e) => setState({
        products: [], loading: false,
        error: e.code === "permission-denied" ? "Permission denied. Publish firestore.rules in the Firebase Console." : "Could not load the catalogue.",
      })
    );
  }, []);

  const value = useMemo(
    () => ({ ...state, bySku: Object.fromEntries(state.products.map((p) => [p.sku, p])) }),
    [state]
  );
  return <CatalogueContext.Provider value={value}>{children}</CatalogueContext.Provider>;
}
