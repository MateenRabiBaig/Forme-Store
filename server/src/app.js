import express from "express";
import helmet from "helmet";
import { requireAuth } from "./auth.js";
import { CheckoutError } from "./domain/checkout.js";
import { ActionError } from "./agent/actions.js";
import { BusyError, InputError } from "./agent/agent.js";
import { LLMError } from "./agent/llm.js";
import { StoreError } from "./store/errors.js";

function requireCustomer(req, res, next) {
  if (req.user.role !== "customer") {
    return res.status(403).json({ error: "Only customer accounts can use the cart or place orders." });
  }
  return next();
}

/**
 * Builds the Express app. Dependencies are passed in (not imported) so tests can supply fakes.
 * `store` is the data layer (Firestore in production, in-memory in tests). The assistant is added here in Step 3.
 * Every route that changes data sits behind requireAuth and uses the verified uid, never one sent by the client.
 */
export function createApp({ verifyToken, store, agent = null, rateLimiter = null, log = () => {} }) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", helmet());
  app.use(express.json({ limit: "20kb" }));

  const authenticate = requireAuth(verifyToken);

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // "Who does the server think I am?" Used by the System check panel in the UI.
  app.get("/api/me", authenticate, (req, res) => res.json(req.user));

  app.get("/api/cart", authenticate, requireCustomer, async (req, res, next) => {
    try {
      res.set("Cache-Control", "no-store").json(await store.getCart(req.user.uid));
    } catch (error) { next(error); }
  });

  app.patch("/api/cart/:sku", authenticate, requireCustomer, async (req, res, next) => {
    const { sku } = req.params;
    const delta = req.body?.delta;
    if (!/^[A-Z]{3}-\d{3}$/.test(sku) || ![1, -1, null].includes(delta)) {
      return res.status(400).json({ error: "Provide a valid product code and cart change." });
    }
    try {
      if (delta === null) {
        await store.setCartLine(req.user.uid, sku, 0);
        return res.json({ sku, qty: 0 });
      }
      const qty = await store.changeCartLine(req.user.uid, sku, delta);
      return res.json({ sku, qty });
    } catch (error) {
      if (error instanceof StoreError) return res.status(error.code === "not_found" ? 404 : 409).json({ error: error.message });
      return next(error);
    }
  });

  // Place a demo order from the signed-in user's cart. The body is ignored on purpose: the cart and the prices
  // are read server-side, so a client cannot choose what it pays.
  app.post("/api/checkout", authenticate, requireCustomer, async (req, res, next) => {
    try {
      const result = await store.placeOrder({ uid: req.user.uid, email: req.user.email });
      return res.status(201).json(result);
    } catch (error) {
      if (error instanceof CheckoutError) {
        return res.status(error.code === "empty" ? 400 : 409).json({ error: error.message, problems: error.problems });
      }
      return next(error);
    }
  });

  // ---- the assistant ----
  // Identity comes only from the verified token. The model never sees or chooses a uid.
  const unavailable = (res) => res.status(503).json({ error: "The assistant is not configured on this server." });
  const limited = (req, res) => {
    const verdict = rateLimiter?.take(req.user.uid) ?? { ok: true };
    if (verdict.ok) return false;
    res.set("Retry-After", String(verdict.retryAfterSeconds));
    res.status(429).json({ error: `Too many messages. Try again in ${verdict.retryAfterSeconds} seconds.`, retryAfterSeconds: verdict.retryAfterSeconds });
    return true;
  };
  const chatErrors = (error, req, res, next) => {
    if (error instanceof InputError) return res.status(400).json({ error: error.message });
    if (error instanceof BusyError) return res.status(409).json({ error: error.message });
    if (error instanceof ActionError) {
      const status = { gone: 404, expired: 410, forbidden: 403 }[error.code] ?? 409;
      return res.status(status).json({ error: error.message });
    }
    if (error instanceof LLMError) {
      log("llm_error", { kind: error.kind, message: error.message, uid: req.user?.uid });
      if (error.kind === "busy") return res.status(503).json({ error: "The AI service is busy right now. Please try again in a minute." });
      return res.status(502).json({ error: "The assistant is not available right now." });
    }
    return next(error);
  };

  app.get("/api/chat", authenticate, (req, res) => (agent ? res.json(agent.state(req.user)) : unavailable(res)));

  app.post("/api/chat", authenticate, async (req, res, next) => {
    if (!agent) return unavailable(res);
    if (limited(req, res)) return undefined;
    try {
      return res.json(await agent.handleMessage(req.user, req.body?.message));
    } catch (error) { return chatErrors(error, req, res, next); }
  });

  for (const action of ["confirm", "cancel"]) {
    app.post(`/api/chat/${action}`, authenticate, async (req, res, next) => {
      if (!agent) return unavailable(res);
      if (action === "confirm" && limited(req, res)) return undefined;
      try {
        return res.json(await agent[action](req.user, req.body?.actionId));
      } catch (error) { return chatErrors(error, req, res, next); }
    });
  }

  app.post("/api/chat/reset", authenticate, (req, res) => {
    if (!agent) return unavailable(res);
    agent.reset(req.user);
    return res.json({ ok: true });
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found." }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON." });
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "Request too large." });
    console.error(err);
    return res.status(500).json({ error: "Something went wrong on the server." });
  });

  return app;
}
