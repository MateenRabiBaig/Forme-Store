// Per-user conversation state, held in memory on the server. Fine for a single-process demo; a deployed
// version would move this to Redis or Firestore. Bounded so a flood of users cannot exhaust memory.

export function createSessionStore({ ttlMs = 2 * 60 * 60 * 1000, maxSessions = 200, now = Date.now } = {}) {
  const sessions = new Map();

  function sweep() {
    const t = now();
    for (const [uid, s] of sessions) if (t - s.touchedAt > ttlMs) sessions.delete(uid);
    while (sessions.size > maxSessions) sessions.delete(sessions.keys().next().value); // oldest inserted first
  }

  return {
    /** The user's session, created on first use. */
    get(uid) {
      sweep();
      let session = sessions.get(uid);
      if (!session) { session = { uid, history: [], visible: [], pending: null, busy: false, touchedAt: now() }; sessions.set(uid, session); }
      session.touchedAt = now();
      sessions.delete(uid); sessions.set(uid, session); // move to the end so the least recently used goes first
      return session;
    },
    peek: (uid) => sessions.get(uid) ?? null,
    reset(uid) { sessions.delete(uid); },
    size: () => sessions.size,
  };
}

/** Fixed-window rate limiter per key. */
export function createRateLimiter({ limit = 15, windowMs = 60_000, now = Date.now } = {}) {
  const buckets = new Map();
  return {
    take(key) {
      const t = now();
      let b = buckets.get(key);
      if (!b || t - b.start >= windowMs) { b = { start: t, count: 0 }; buckets.set(key, b); }
      if (buckets.size > 5000) for (const [k, v] of buckets) if (t - v.start >= windowMs) buckets.delete(k);
      if (b.count >= limit) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((b.start + windowMs - t) / 1000)) };
      b.count += 1;
      return { ok: true };
    },
  };
}
