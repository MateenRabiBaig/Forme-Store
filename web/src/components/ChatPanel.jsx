import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { cancelAction, confirmAction, loadChat, resetChat, sendChat } from "../lib/chatApi.js";

const TOOL_LABELS = {
  search_products: "Searched the catalogue", get_product: "Looked up a product", view_cart: "Read your cart",
  add_to_cart: "Add to cart", set_cart_quantity: "Change cart quantity", remove_from_cart: "Remove from cart",
  clear_cart: "Empty cart", propose_checkout: "Prepared your order", list_my_orders: "Read your orders",
  add_product: "Add product", update_product: "Update product", adjust_stock: "Adjust stock",
  list_low_stock: "Checked low stock", list_orders: "Read orders", propose_remove_product: "Prepared a removal",
};
export const toolLabel = (name) => TOOL_LABELS[name] ?? name;

const SUGGESTIONS = {
  customer: ["Show me wireless headphones under 6000", "Add the cheapest one to my cart", "What's in my cart?"],
  admin: ["Which products are low on stock?", "Add a product: Linen Notebook, stationery, price 450, stock 25", "Remove the canvas tote"],
};

function Trace({ steps }) {
  if (!steps?.length) return null;
  return (
    <ul className="chat-trace" aria-label="What the assistant did">
      {steps.map((s, i) => (
        <li key={i} className={s.ok ? "" : "bad"}>
          <span className="mono">{s.ok ? "done" : "failed"}</span> {toolLabel(s.tool)}{!s.ok && s.summary ? `: ${s.summary}` : ""}
        </li>
      ))}
    </ul>
  );
}

export default function ChatPanel({ open, onClose }) {
  const { role, getToken } = useAuth();
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loaded = useRef(false);
  const endRef = useRef(null);

  // Restore the conversation the server still remembers, the first time the panel opens.
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    (async () => {
      const res = await loadChat(await getToken());
      if (res.ok) { setMessages(res.data.messages ?? []); setPending(res.data.pending ?? null); }
      else setError(res.error);
    })();
  }, [open, getToken]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "end" }); }, [messages, pending, busy]);

  const run = useCallback(async (fn, onOk) => {
    setBusy(true); setError("");
    try {
      const res = await fn(await getToken());
      if (res.ok) onOk(res.data); else setError(res.error);
      return res.ok;
    } catch { setError("Something went wrong. Please try again."); return false; }
    finally { setBusy(false); }
  }, [getToken]);

  async function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setText("");
    setMessages((m) => [...m, { role: "user", text: message }]);
    const ok = await run((t) => sendChat(t, message), (d) => {
      setMessages((m) => [...m, { role: "assistant", text: d.reply, trace: d.trace }]);
      setPending(d.pending ?? null);
    });
    if (!ok) setText(message); // let the person resend without retyping
  }

  const decide = (fn) => run((t) => fn(t, pending.id), (d) => {
    setMessages((m) => [...m, { role: "assistant", text: d.reply }]);
    setPending(null);
  });

  async function reset() {
    await run((t) => resetChat(t), () => { setMessages([]); setPending(null); });
  }

  if (!open) return null;
  return (
    <aside className="chat" aria-label="Assistant">
      <div className="chat-head">
        <h2>Assistant</h2>
        <span>
          <button type="button" className="btn btn-quiet" onClick={reset} disabled={busy}>New chat</button>{" "}
          <button type="button" className="btn btn-quiet" onClick={onClose} aria-label="Close assistant">Close</button>
        </span>
      </div>

      <div className="chat-log" role="log" aria-live="polite">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p>Ask in plain words. The assistant works on your real {role === "admin" ? "catalogue and orders" : "cart and orders"}.</p>
            <ul>{SUGGESTIONS[role === "admin" ? "admin" : "customer"].map((s) => (
              <li key={s}><button type="button" className="chat-suggest" onClick={() => setText(s)}>{s}</button></li>
            ))}</ul>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg chat-${m.role}`}>
            <span className="chat-who mono">{m.role === "user" ? "You" : "Assistant"}</span>
            <p>{m.text}</p>
            <Trace steps={m.trace} />
          </div>
        ))}
        {busy && <p className="chat-wait mono">Working…</p>}
        {pending && (
          <div className="chat-pending" role="group" aria-label="Waiting for your confirmation">
            <span className="mono">Needs your confirmation</span>
            <p>{pending.summary}</p>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide(confirmAction)}>Confirm</button>{" "}
            <button type="button" className="btn" disabled={busy} onClick={() => decide(cancelAction)}>Cancel</button>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && <p className="alert" role="alert">{error}</p>}
      <form className="chat-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="chat-input">Message to the assistant</label>
        <input id="chat-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000}
          placeholder="Ask the assistant…" autoComplete="off" disabled={busy} />
        <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>Send</button>
      </form>
    </aside>
  );
}
