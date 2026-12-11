// A "pending action" is a risky operation the model has proposed but a person has not yet approved.
// It lives on the server session, is bound to the signed-in user, expires, and can only be run by
// confirmPending() when that user presses Confirm. The model has no tool that can do either.
import { randomUUID } from "node:crypto";

export const PENDING_TTL_MS = 10 * 60 * 1000;

export function stagePending(session, now, { kind, summary, payload }) {
  const pending = { id: randomUUID(), kind, summary, payload, expiresAt: (now ? now() : Date.now()) + PENDING_TTL_MS };
  session.pending = pending; // replaces any earlier proposal: only one thing waits at a time
  return pending;
}

/** What the UI is allowed to see of a pending action. */
export const publicPending = (pending) => (pending ? { id: pending.id, kind: pending.kind, summary: pending.summary } : null);
