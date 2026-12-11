import { NavLink } from "react-router-dom";
import { STORE_NAME } from "../lib/config.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { useCart } from "../data/CartContext.jsx";

export default function Header({ onToggleChat = () => {}, chatOpen = false }) {
  const { user, role, signOut } = useAuth();
  const { cart, loading, error } = useCart();
  const link = ({ isActive }) => (isActive ? "nav-link on" : "nav-link");
  return (
    <header className="masthead">
      <div className="wrap masthead-row">
        <NavLink to="/" className="brand brand-name">{STORE_NAME}</NavLink>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end className={link}>Shop</NavLink>
          {role === "customer" && (
            <>
              <NavLink to="/cart" className={link}>
                Cart <span className="mono count" aria-live="polite">{loading || error ? "–" : cart.count}</span>
              </NavLink>
              <NavLink to="/orders" className={link}>Orders</NavLink>
            </>
          )}
          {role === "admin" && <NavLink to="/admin" className={link}>Admin</NavLink>}
          <NavLink to="/status" className={link}>Status</NavLink>
        </nav>
        <div className="session">
          <button type="button" className={chatOpen ? "btn btn-quiet btn-on" : "btn btn-quiet"} aria-pressed={chatOpen} onClick={onToggleChat}>Assistant</button>
          <span className="session-email">{user.email}</span>
          {role === "admin" && <span className="tag tag-admin">Admin</span>}
          <button type="button" className="btn btn-quiet" onClick={signOut}>Sign out</button>
        </div>
      </div>
    </header>
  );
}
