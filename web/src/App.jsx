import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext.jsx";
import { CartProvider } from "./data/CartContext.jsx";
import { CatalogueProvider } from "./data/CatalogueContext.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import CartPage from "./pages/CartPage.jsx";
import OrdersPage from "./pages/OrdersPage.jsx";
import ShopPage from "./pages/ShopPage.jsx";
import StatusPage from "./pages/StatusPage.jsx";
import ChatPanel from "./components/ChatPanel.jsx";
import Header from "./components/Header.jsx";
import SetupNotice from "./components/SetupNotice.jsx";
import { readFirebaseConfig, STORE_NAME } from "./lib/config.js";

function SignedIn() {
  const { user, role } = useAuth();
  const [chatOpen, setChatOpen] = useState(false);
  // On wide screens the page makes room for the panel, so cart and catalogue changes stay visible while chatting.
  useEffect(() => { document.body.classList.toggle("chat-open", chatOpen); return () => document.body.classList.remove("chat-open"); }, [chatOpen]);
  return (
    <CatalogueProvider>
      <CartProvider key={`${user.uid}:${role}`}>
        <Header chatOpen={chatOpen} onToggleChat={() => setChatOpen((v) => !v)} />
        <Routes>
          <Route path="/" element={<ShopPage />} />
          <Route path="/cart" element={role === "admin" ? <Navigate to="/admin" replace /> : <CartPage />} />
          <Route path="/orders" element={role === "admin" ? <Navigate to="/admin" replace /> : <OrdersPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/status" element={<StatusPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} />
      </CartProvider>
    </CatalogueProvider>
  );
}

function Shell() {
  const { user, loading } = useAuth();
  if (loading) return <main className="wrap"><p className="muted">Loading…</p></main>;
  if (user) return <SignedIn />;
  return (
    <>
      <header className="masthead">
        <div className="wrap masthead-row">
          <span className="brand-name">{STORE_NAME}</span>
        </div>
      </header>
      <AuthPage />
    </>
  );
}

export default function App() {
  const { missing } = readFirebaseConfig(import.meta.env);
  if (missing.length) return <SetupNotice missing={missing} />;
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Shell />
      </BrowserRouter>
    </AuthProvider>
  );
}
