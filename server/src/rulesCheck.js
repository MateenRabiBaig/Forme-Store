// Live check of the Firestore security rules, using only the public REST APIs and a throwaway customer
// account (created, used, then deleted). This is what a real customer's browser could do, so a "denied"
// result here is proof that the rules hold, not an assumption.

const str = (stringValue) => ({ stringValue });
const int = (n) => ({ integerValue: String(n) });

/**
 * @returns {Promise<{name:string, expected:'allowed'|'denied', status:number, pass:boolean}[]>}
 * `fetchImpl` and the base URLs are parameters so the logic can be tested against a local fake.
 */
export async function runRulesCheck({
  apiKey, projectId, sku = "AUD-001",
  identityBase = "https://identitytoolkit.googleapis.com",
  firestoreBase = "https://firestore.googleapis.com",
  fetchImpl = fetch,
}) {
  const docs = `${firestoreBase}/v1/projects/${projectId}/databases/(default)/documents`;
  const email = `rules-check-${Date.now()}@example.invalid`;

  const signUp = await fetchImpl(`${identityBase}/v1/accounts:signUp?key=${apiKey}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: `Tmp-${Math.random().toString(36).slice(2)}9!`, returnSecureToken: true }),
  });
  if (!signUp.ok) {
    const detail = await signUp.text();
    throw new Error(`Could not create the temporary test user (${signUp.status}). Is Email/Password sign-in enabled?\n${detail.slice(0, 300)}`);
  }
  const { idToken, localId: uid } = await signUp.json();

  const call = async (method, path, { token = idToken, fields } = {}) => {
    const res = await fetchImpl(`${docs}/${path}`, {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: fields ? JSON.stringify({ fields }) : undefined,
    });
    return res.status;
  };

  const product = (sku) => ({ sku: str(sku), name: str("Rules check item"), category: str("Desk"), price: int(100), stock: int(1) });
  const cases = [
    ["anyone can read the catalogue (not signed in)", "allowed", () => call("GET", `products/${sku}`, { token: null })],
    ["a customer can read the catalogue", "allowed", () => call("GET", `products/${sku}`)],
    ["a customer cannot create a product", "denied", () => call("PATCH", "products/ZZZ-999", { fields: product("ZZZ-999") })],
    ["a customer cannot change a price", "denied", () => call("PATCH", `products/${sku}`, { fields: { ...product(sku), price: int(1) } })],
    ["a customer cannot delete a product", "denied", () => call("DELETE", `products/${sku}`)],
    ["a signed-out visitor cannot write a product", "denied", () => call("PATCH", "products/ZZZ-999", { token: null, fields: product("ZZZ-999") })],
    ["a customer cannot write into someone else's cart", "denied", () => call("PATCH", `users/not-me/cart/${sku}`, { fields: { productId: str(sku), qty: int(1) } })],
    ["a customer can add a valid line to their own cart", "allowed", () => call("PATCH", `users/${uid}/cart/${sku}`, { fields: { productId: str(sku), qty: int(1) } })],
    ["a cart line cannot exceed the quantity limit", "denied", () => call("PATCH", `users/${uid}/cart/${sku}`, { fields: { productId: str(sku), qty: int(999) } })],
    ["a cart line cannot hold an unknown product", "denied", () => call("PATCH", `users/${uid}/cart/NOP-000`, { fields: { productId: str("NOP-000"), qty: int(1) } })],
    ["a customer cannot give themselves a role", "denied", () => call("PATCH", `users/${uid}`, { fields: { email: str(email), role: str("admin") } })],
    ["a customer cannot create an order directly", "denied", () => call("PATCH", "orders/fake-order", { fields: { userId: str(uid), total: int(1) } })],
  ];

  const results = [];
  try {
    for (const [name, expected, run] of cases) {
      const status = await run();
      const allowed = status >= 200 && status < 300 || status === 404; // 404 = permitted but nothing there
      results.push({ name, expected, status, pass: expected === "allowed" ? allowed : status === 403 });
    }
  } finally {
    await call("DELETE", `users/${uid}/cart/${sku}`).catch(() => {});
    await fetchImpl(`${identityBase}/v1/accounts:delete?key=${apiKey}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken }),
    }).catch(() => {});
  }
  return results;
}
