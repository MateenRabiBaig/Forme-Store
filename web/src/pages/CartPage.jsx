import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useCart } from "../data/CartContext.jsx";
import { placeOrder } from "../lib/api.js";
import { formatPrice } from "../lib/format.js";

export default function CartPage() {
  const { cart, change, remove, loading, error, refresh } = useCart();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const [notice, setNotice] = useState("");

  async function adjust(action) {
    const result = await action();
    setNotice(result.ok ? "" : result.message);
  }

  async function checkout() {
    setBusy(true);
    setFailure(null);
    const result = await placeOrder(await getToken());
    if (result.ok) {
      refresh?.();
      return navigate("/orders", { state: { placed: result.data } });
    }
    setFailure(result);
    setBusy(false);
  }

  if (loading || error || cart.items.length === 0) {
    return (
      <main className="wrap stack">
        <div className="page-head"><h1>Cart</h1></div>
        {loading ? <p role="status">Loading your cart…</p> : error ? (
          <div>
            <p className="alert" role="alert">{error}</p>
            <button type="button" className="btn" onClick={refresh}>Try again</button>
          </div>
        ) : (
          <p className="muted">Your cart is empty. <Link to="/">Browse the shop</Link>, or ask the assistant to find something.</p>
        )}
      </main>
    );
  }

  return (
    <main className="wrap stack">
      <div className="page-head"><h1>Cart</h1><p className="muted mono">{cart.count} items</p></div>
      <p className="notice-line" role="status" aria-live="polite">{notice}</p>

      <div className="cart-layout">
        <div className="table-scroll" tabIndex={0} aria-label="Cart items">
          <table className="ledger">
            <thead><tr><th>Code</th><th>Product</th><th className="num">Price</th><th>Quantity</th><th className="num">Line</th><th /></tr></thead>
            <tbody>
              {cart.items.map((item) => (
                <tr key={item.sku} className={item.problem ? "row-problem" : ""}>
                  <td className="mono">{item.sku}</td>
                  <td>
                    {item.product ? item.product.name : <span className="muted">Unknown product</span>}
                    {item.problem && <div className="problem">{item.problem}</div>}
                  </td>
                  <td className="num mono">{item.product ? formatPrice(item.product.price) : "—"}</td>
                  <td>
                    <div className="stepper">
                      <button type="button" className="btn btn-quiet" aria-label={`Fewer ${item.sku}`} onClick={() => adjust(() => change(item.sku, -1))}>−</button>
                      <span className="mono" aria-label={`Quantity of ${item.sku}`}>{item.qty}</span>
                      <button type="button" className="btn btn-quiet" aria-label={`More ${item.sku}`} onClick={() => adjust(() => change(item.sku, 1))}>+</button>
                    </div>
                  </td>
                  <td className="num mono">{item.product ? formatPrice(item.lineTotal) : "—"}</td>
                  <td><button type="button" className="btn btn-quiet" onClick={() => adjust(() => remove(item.sku))}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside className="panel summary" aria-label="Order summary">
          <h2>Summary</h2>
          <dl className="sum-rows">
            <div><dt>Items</dt><dd className="mono">{cart.count}</dd></div>
            <div className="sum-total"><dt>Total</dt><dd className="mono">{formatPrice(cart.total)}</dd></div>
          </dl>
          {cart.hasProblems && <p className="alert" role="alert">Fix the items marked above before ordering.</p>}
          {failure && (
            <div className="alert" role="alert">
              <p>{failure.error}</p>
              {failure.problems?.length > 1 && <ul>{failure.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
            </div>
          )}
          <button type="button" className="btn btn-primary" disabled={busy || cart.hasProblems} onClick={checkout}>
            {busy ? "Placing order…" : "Place demo order"}
          </button>
          <p className="muted small">Demo checkout: no payment is taken and nothing is shipped.</p>
        </aside>
      </div>
    </main>
  );
}
