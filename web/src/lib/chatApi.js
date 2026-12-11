const OFFLINE = "Cannot reach the server. Is it running? (npm run dev)";

/** One call to the assistant's API. Resolves to { ok: true, data } or { ok: false, error, status }; never throws. */
async function call(token, method, path, body, fetchImpl) {
  try {
    const res = await fetchImpl(path, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data };
    if (data.error) return { ok: false, error: data.error, status: res.status };
    return { ok: false, error: res.status >= 500 ? OFFLINE : `Server answered ${res.status}.`, status: res.status };
  } catch {
    return { ok: false, error: OFFLINE, status: 0 };
  }
}

export const loadChat = (token, f = fetch) => call(token, "GET", "/api/chat", null, f);
export const sendChat = (token, message, f = fetch) => call(token, "POST", "/api/chat", { message }, f);
export const confirmAction = (token, actionId, f = fetch) => call(token, "POST", "/api/chat/confirm", { actionId }, f);
export const cancelAction = (token, actionId, f = fetch) => call(token, "POST", "/api/chat/cancel", { actionId }, f);
export const resetChat = (token, f = fetch) => call(token, "POST", "/api/chat/reset", {}, f);
