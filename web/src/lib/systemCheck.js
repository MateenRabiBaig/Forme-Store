/**
 * Runs the end-to-end checks that prove the pieces are wired together. Dependencies are injected so the
 * logic is testable. Returns [{ id, label, ok, detail }]; never throws.
 */
export async function runSystemChecks({ user, role, getToken, fetchMe, countProducts }) {
  const results = [];
  results.push({ id: "auth", label: "Signed in with Firebase", ok: !!user, detail: user?.email ?? "Not signed in" });
  results.push({ id: "role", label: "Role in your sign-in token", ok: true, detail: role });

  let me;
  try {
    me = await fetchMe(await getToken());
  } catch {
    me = { ok: false, error: "Could not get a sign-in token." };
  }
  results.push({
    id: "server", label: "Server verifies your token", ok: me.ok,
    detail: me.ok ? `uid ${String(me.data.uid).slice(0, 8)}…` : me.error,
  });
  results.push({
    id: "agree", label: "Server and browser agree on your role", ok: me.ok && me.data.role === role,
    detail: me.ok ? `server says ${me.data.role}` : "Skipped: the server check failed",
  });

  try {
    const count = await countProducts();
    results.push({
      id: "catalogue", label: "Catalogue readable from Firestore", ok: count > 0,
      detail: count > 0 ? `${count} products` : "No products found. Run: npm run seed",
    });
  } catch (error) {
    results.push({
      id: "catalogue", label: "Catalogue readable from Firestore", ok: false,
      detail: error?.code === "permission-denied"
        ? "Permission denied. Publish firestore.rules in the Firebase Console."
        : (error?.message || "Could not read Firestore."),
    });
  }
  return results;
}
