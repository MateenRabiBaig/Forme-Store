import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { useAuth } from "../auth/AuthContext.jsx";
import OrderList from "../components/OrderList.jsx";
import ProductForm from "../components/ProductForm.jsx";
import { useCatalogue } from "../data/CatalogueContext.jsx";
import { getFirebase } from "../firebase.js";
import { formatPrice, stockStatus } from "../lib/format.js";

function ProductsAdmin() {
  const { products } = useCatalogue();
  const [mode, setMode] = useState(null); // null | "new" | { edit: product }
  const [confirming, setConfirming] = useState(null);
  const [error, setError] = useState("");
  const db = () => getFirebase().db;

  async function save(value) {
    const { sku, ...rest } = value;
    if (mode === "new") await setDoc(doc(db(), "products", sku), { ...value, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    else await updateDoc(doc(db(), "products", sku), { ...rest, updatedAt: serverTimestamp() });
    setMode(null);
  }

  async function remove(sku) {
    setError("");
    try { await deleteDoc(doc(db(), "products", sku)); setConfirming(null); }
    catch { setError(`Could not delete ${sku}.`); }
  }

  return (
    <section className="stack" aria-label="Products">
      <div className="panel-head plain">
        <p className="muted mono">{products.length} products</p>
        {!mode && <button type="button" className="btn btn-primary" onClick={() => setMode("new")}>Add product</button>}
      </div>
      {mode && (
        <ProductForm
          key={mode === "new" ? "new" : mode.edit.sku}
          initial={mode === "new" ? null : mode.edit}
          existingSkus={products.map((p) => p.sku)}
          onSave={save}
          onCancel={() => setMode(null)}
        />
      )}
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="table-scroll" tabIndex={0} aria-label="Products">
        <table className="ledger">
          <thead><tr><th>Code</th><th>Product</th><th>Category</th><th className="num">Price</th><th>Stock</th><th /></tr></thead>
          <tbody>
            {products.map((p) => {
              const stock = stockStatus(p.stock);
              return (
                <tr key={p.sku}>
                  <td className="mono">{p.sku}</td><td>{p.name}</td><td className="muted">{p.category}</td>
                  <td className="num mono">{formatPrice(p.price)}</td>
                  <td className={`stock stock-${stock.level}`}>{stock.label}</td>
                  <td className="actions">
                    {confirming === p.sku ? (
                      <>
                        <button type="button" className="btn btn-danger" onClick={() => remove(p.sku)}>Confirm delete</button>
                        <button type="button" className="btn btn-quiet" onClick={() => setConfirming(null)}>Keep</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-quiet" aria-label={`Edit ${p.sku}`} onClick={() => setMode({ edit: p })}>Edit</button>
                        <button type="button" className="btn btn-quiet" aria-label={`Delete ${p.sku}`} onClick={() => setConfirming(p.sku)}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function OrdersAdmin() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  useEffect(
    () => onSnapshot(collection(getFirebase().db, "orders"),
      (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setError("Could not load orders.")),
    []
  );
  if (error) return <p className="alert" role="alert">{error}</p>;
  return orders === null ? <p className="muted">Loading…</p> : <OrderList orders={orders} showCustomer />;
}

export default function AdminPage() {
  const { role } = useAuth();
  const [tab, setTab] = useState("products");
  if (role !== "admin") {
    return <main className="wrap"><p className="alert" role="alert">This area is for admins only.</p></main>;
  }
  return (
    <main className="wrap stack">
      <div className="page-head"><h1>Admin</h1></div>
      <div className="tabs" role="tablist" aria-label="Admin sections">
        {["products", "orders"].map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "tab on" : "tab"} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {tab === "products" ? <ProductsAdmin /> : <OrdersAdmin />}
    </main>
  );
}
