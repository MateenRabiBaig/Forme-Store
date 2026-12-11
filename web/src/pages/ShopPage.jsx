import { useMemo, useState } from "react";
import { searchProducts } from "../../../shared/search.js";
import { CATEGORIES } from "../../../shared/product.js";
import ProductCard from "../components/ProductCard.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { useCart } from "../data/CartContext.jsx";
import { useCatalogue } from "../data/CatalogueContext.jsx";

export default function ShopPage() {
  const { role } = useAuth();
  const { products, loading, error } = useCatalogue();
  const { qtyOf, change } = useCart();
  const [filters, setFilters] = useState({ query: "", category: "", sort: "relevance", inStockOnly: false });
  const [notice, setNotice] = useState("");

  const results = useMemo(
    () => searchProducts(products, { ...filters, category: filters.category || undefined }),
    [products, filters]
  );
  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function add(sku) {
    const result = await change(sku, 1);
    const name = products.find((p) => p.sku === sku)?.name ?? sku;
    setNotice(result.ok ? `${name} added to your cart.` : result.message);
  }

  return (
    <main className="wrap stack">
      <div className="page-head shop-head">
        <h1>Shop</h1>
        <p className="muted mono">{loading ? "Loading…" : `${results.length} of ${products.length} items`}</p>
      </div>

      <form className="toolbar" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="field grow"><span>Search</span>
          <input type="search" value={filters.query} onChange={set("query")} placeholder="e.g. wireless headphones" /></label>
        <label className="field"><span>Category</span>
          <select value={filters.category} onChange={set("category")}>
            <option value="">All</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <label className="field"><span>Sort</span>
          <select value={filters.sort} onChange={set("sort")}>
            <option value="relevance">Relevance</option><option value="price-asc">Price, low to high</option>
            <option value="price-desc">Price, high to low</option><option value="name">Name</option>
          </select></label>
        <label className="check-inline"><input type="checkbox" checked={filters.inStockOnly} onChange={set("inStockOnly")} /> In stock only</label>
      </form>

      <p className="notice-line" role="status" aria-live="polite">{notice}</p>

      {error ? <p className="alert" role="alert">{error}</p>
        : loading ? null
        : products.length === 0 ? <p className="muted">No products yet. Run <code>npm run seed</code>.</p>
        : results.length === 0 ? <p className="muted">Nothing matches. Try fewer words, or clear the filters.</p>
        : (
          <div className="shelf">
            {results.map((p) => <ProductCard key={p.sku} product={p} inCart={qtyOf(p.sku)} onAdd={role === "customer" ? add : undefined} />)}
          </div>
        )}
    </main>
  );
}
