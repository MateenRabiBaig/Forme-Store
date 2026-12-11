import { formatDate, toMillis } from "../lib/dates.js";
import { formatPrice } from "../lib/format.js";

/** Orders, newest first. `showCustomer` adds the buyer's email (admin view). */
export default function OrderList({ orders, showCustomer = false }) {
  if (orders.length === 0) return <p className="muted">No orders yet.</p>;
  const sorted = [...orders].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  return (
    <div className="orders">
      {sorted.map((order) => (
        <article className="order" key={order.id}>
          <header className="order-head">
            <span className="mono order-id">#{order.id.slice(0, 8).toUpperCase()}</span>
            <span className="muted">{formatDate(order.createdAt)}</span>
            {showCustomer && <span className="muted mono">{order.email}</span>}
            <span className="tag">{order.status}</span>
            {order.demo && <span className="tag tag-demo">demo, no payment</span>}
          </header>
          <ul className="order-lines">
            {order.lines.map((l) => (
              <li key={l.sku}><span className="mono">{l.sku}</span><span>{l.name}</span>
                <span className="mono">{l.qty} × {formatPrice(l.price)}</span></li>
            ))}
          </ul>
          <p className="order-total">Total <span className="mono">{formatPrice(order.total)}</span></p>
        </article>
      ))}
    </div>
  );
}
