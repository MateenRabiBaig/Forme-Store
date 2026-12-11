import { useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { describeAuthError } from "../lib/authErrors.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const creating = mode === "signup";

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event) {
    event.preventDefault();
    const email = form.email.trim();
    if (!EMAIL.test(email)) return setError("Enter a valid email address.");
    if (form.password.length < 6) return setError("Password must be at least 6 characters.");
    setError("");
    setBusy(true);
    try {
      if (creating) await signUp(form.name.trim(), email, form.password);
      else await signIn(email, form.password);
    } catch (e) {
      setError(describeAuthError(e));
      setBusy(false);
    }
  }

  return (
    <main className="wrap auth">
      <div className="auth-intro">
        <h1>{creating ? "Open an account" : "Sign in"}</h1>
        <p className="muted">
          Manage your cart and orders with the store assistant.
        </p>
      </div>

      <form className="panel auth-form" onSubmit={submit} noValidate>
        <div className="tabs" role="tablist" aria-label="Sign in or create an account">
          <button type="button" role="tab" aria-selected={!creating} className={!creating ? "tab on" : "tab"}
            onClick={() => { setMode("signin"); setError(""); }}>Sign in</button>
          <button type="button" role="tab" aria-selected={creating} className={creating ? "tab on" : "tab"}
            onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
        </div>

        {creating && (
          <label className="field">
            <span>Name (optional)</span>
            <input value={form.name} onChange={set("name")} autoComplete="name" maxLength={60} />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" value={form.email} onChange={set("email")} autoComplete="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={form.password} onChange={set("password")}
            autoComplete={creating ? "new-password" : "current-password"} />
        </label>

        <p className="alert" role="alert" hidden={!error}>{error}</p>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Please wait…" : creating ? "Create account" : "Sign in"}
        </button>
        <p className="muted small">Demo project: do not reuse a real password.</p>
      </form>
    </main>
  );
}
