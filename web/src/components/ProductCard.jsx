import { formatPrice, stockStatus } from "../lib/format.js";

export default function ProductCard({ product, inCart, onAdd }) {
  const stock = stockStatus(product.stock);
  const soldOut = stock.level === "out";
  return (
    <article className="item" aria-label={product.name}>
      {product.image && (
        <img
          key={product.image}
          className="item-image"
          src={product.image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => { event.currentTarget.hidden = true; }}
        />
      )}
      <div className="item-body">
        <p className="item-category">{product.category}</p>
        <h3 className="item-name">{product.name}</h3>
        <p className="item-desc">{product.description}</p>
        <div className="item-meta">
          <span className="item-price mono">{formatPrice(product.price)}</span>
          <span className={`stock stock-${stock.level}`}>{stock.label}</span>
        </div>
        {onAdd && (
          <button type="button" className="btn btn-primary item-add" disabled={soldOut} onClick={() => onAdd(product.sku)}>
            {soldOut ? "Unavailable" : "Add to cart"}
          </button>
        )}
        {inCart > 0 && <p className="item-incart mono">In your cart: {inCart}</p>}
      </div>
    </article>
  );
}
