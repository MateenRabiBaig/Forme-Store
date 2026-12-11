const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** 4999 -> "₹4,999". Prices are stored as whole rupees. */
export function formatPrice(rupees) {
  return Number.isFinite(rupees) ? inr.format(rupees) : "—";
}

/** Stock as a short label plus a level the UI can style. */
export function stockStatus(stock) {
  if (!Number.isFinite(stock) || stock <= 0) return { label: "Out of stock", level: "out" };
  if (stock <= 5) return { label: `Only ${stock} left`, level: "low" };
  return { label: `${stock} in stock`, level: "ok" };
}
