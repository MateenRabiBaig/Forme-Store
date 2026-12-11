import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import OrderList from "../components/OrderList.jsx";
import { getFirebase } from "../firebase.js";
import { formatPrice } from "../lib/format.js";

export default function OrdersPage() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // The where() clause is required: the security rules only allow reading your own orders.
    const q = query(collection(getFirebase().db, "orders"), where("userId", "==", user.uid));
    return onSnapshot(q, (snap) => setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setError("Could not load your orders."));
  }, [user.uid]);

  return (
    <main className="wrap stack">
      <div className="page-head"><h1>Your orders</h1></div>
      {state?.placed && (
        <p className="banner" role="status">
          Order <span className="mono">#{state.placed.orderId.slice(0, 8).toUpperCase()}</span> placed for{" "}
          <span className="mono">{formatPrice(state.placed.total)}</span>. This is a demo: no payment was taken.
        </p>
      )}
      {error ? <p className="alert" role="alert">{error}</p> : orders === null ? <p className="muted">Loading…</p> : <OrderList orders={orders} />}
    </main>
  );
}
