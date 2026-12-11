// Authentication for the API. The browser sends its Firebase ID token as "Authorization: Bearer <token>";
// we verify it with the Firebase Admin SDK. Nothing the client says about WHO it is is trusted except
// what that verified token contains.

/** Admin only when the token carries the custom claim admin === true (strictly: the string "true" does not count). */
export function roleFromClaims(decoded) {
  return decoded && decoded.admin === true ? "admin" : "customer";
}

/**
 * Express middleware factory. `verifyToken(idToken)` must resolve to the decoded token or throw.
 * It is injected so tests can run without Firebase.
 */
export function requireAuth(verifyToken) {
  return async function authenticate(req, res, next) {
    const match = /^Bearer (.+)$/.exec(req.get("authorization") || "");
    if (!match) return res.status(401).json({ error: "Sign in required." });
    try {
      const decoded = await verifyToken(match[1]);
      req.user = { uid: decoded.uid, email: decoded.email ?? null, role: roleFromClaims(decoded) };
      return next();
    } catch {
      // Do not leak why: expired, malformed and revoked tokens all look the same to the caller.
      return res.status(401).json({ error: "Your session is not valid. Sign in again." });
    }
  };
}

/** Use after requireAuth. Rejects anyone who is not an admin. */
export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admins only." });
  return next();
}
