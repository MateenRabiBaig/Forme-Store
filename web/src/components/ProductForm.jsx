import { useState } from "react";
import { CATEGORIES, validateProduct } from "../../../shared/product.js";

const blank = { sku: "", name: "", category: CATEGORIES[0], price: "", stock: "", description: "", tags: "" };
const fromProduct = (p) => ({ ...p, price: String(p.price), stock: String(p.stock), tags: (p.tags ?? []).join(", ") });

/**
 * Add or edit a product. Validation uses the same function as the server and the AI tools.
 * `onSave(value)` receives the cleaned product and may throw; its message is shown to the admin.
 */
export default function ProductForm({ initial, existingSkus = [], onSave, onCancel }) {
  const editing = !!initial;
  const [form, setForm] = useState(editing ? fromProduct(initial) : blank);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event) {
    event.preventDefault();
    const result = validateProduct({
      ...form,
      price: form.price.trim() === "" ? NaN : Number(form.price),
      stock: form.stock.trim() === "" ? NaN : Number(form.stock),
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
    });
    if (!result.ok) return setErrors(result.errors);
    if (!editing && existingSkus.includes(result.value.sku)) return setErrors([`${result.value.sku} already exists. Edit it instead.`]);
    setErrors([]);
    setBusy(true);
    try {
      await onSave(result.value);
    } catch (error) {
      setErrors([error?.code === "permission-denied" ? "Permission denied by the security rules." : "Could not save. Please try again."]);
      setBusy(false);
    }
  }

  return (
    <form className="panel product-form" onSubmit={submit} noValidate aria-label={editing ? `Edit ${initial.sku}` : "Add product"}>
      <h2>{editing ? `Edit ${initial.sku}` : "Add product"}</h2>
      <div className="form-grid">
        <label className="field"><span>Code</span>
          <input value={form.sku} onChange={set("sku")} disabled={editing} placeholder="AUD-010" maxLength={7} /></label>
        <label className="field grow"><span>Name</span><input value={form.name} onChange={set("name")} maxLength={80} /></label>
        <label className="field"><span>Category</span>
          <select value={form.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Price (₹)</span><input inputMode="numeric" value={form.price} onChange={set("price")} /></label>
        <label className="field"><span>Stock</span><input inputMode="numeric" value={form.stock} onChange={set("stock")} /></label>
      </div>
      <label className="field"><span>Description</span>
        <textarea rows={3} value={form.description} onChange={set("description")} maxLength={400} /></label>
      <label className="field"><span>Image URL (optional)</span>
        <input type="url" value={form.image ?? ""} onChange={set("image")} placeholder="https://" maxLength={2048} /></label>
      <label className="field"><span>Tags (comma separated)</span><input value={form.tags} onChange={set("tags")} /></label>

      {errors.length > 0 && <ul className="alert" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add product"}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
