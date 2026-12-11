/** Asks the server who it thinks we are. Resolves to { ok, data } or { ok: false, error }; never throws. */
export async function fetchMe(token, fetchImpl = fetch) {
  try {
    const res = await fetchImpl("/api/me", { headers: { authorization: `Bearer ${token}` } });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: body };
    if (body.error) return { ok: false, error: body.error };
    // The dev proxy answers 5xx with no JSON when nothing is listening on the server port.
    return { ok: false, error: res.status >= 500 ? "Cannot reach the server. Is it running? (npm run dev)" : `Server answered ${res.status}.` };
  } catch {
    return { ok: false, error: "Cannot reach the server. Is it running? (npm run dev)" };
  }
}

/** Places a demo order from the signed-in user's server-side cart. Resolves to { ok, data } or { ok: false, error, problems }. */
export async function placeOrder(token, fetchImpl = fetch) {
  try {
    const res = await fetchImpl("/api/checkout", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: body };
    if (body.error) return { ok: false, error: body.error, problems: body.problems ?? [] };
    return { ok: false, error: res.status >= 500 ? "Cannot reach the server. Is it running? (npm run dev)" : `Server answered ${res.status}.`, problems: [] };
  } catch {
    return { ok: false, error: "Cannot reach the server. Is it running? (npm run dev)", problems: [] };
  }
}

async function cartRequest(token, path, options = {}) {
  const response = await fetch(`/api/cart${path}`, {
    ...options,
    signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${token}`, ...(options.body && { "content-type": "application/json" }) },
  }).catch(() => { throw new Error("Could not reach the cart service. Try again."); });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error ?? "Could not reach the cart service.");
  return data;
}

export const fetchCart = (token) => cartRequest(token, "");

export const updateCartLine = (token, sku, delta) => cartRequest(token, `/${encodeURIComponent(sku)}`, {
  method: "PATCH",
  body: JSON.stringify({ delta }),
});

