import { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { useAuth } from "../auth/AuthContext.jsx";
import { getFirebase } from "../firebase.js";
import { fetchMe } from "../lib/api.js";
import { runSystemChecks } from "../lib/systemCheck.js";

export default function SystemCheck() {
  const { user, role, getToken, refreshRole } = useAuth();
  const [results, setResults] = useState(null);

  const run = useCallback(async () => {
    setResults(null);
    const freshRole = (await refreshRole().catch(() => null)) ?? role; // compare against the latest claim, not a stale one
    setResults(
      await runSystemChecks({
        user, role: freshRole, getToken, fetchMe,
        countProducts: async () => (await getDocs(collection(getFirebase().db, "products"))).size,
      })
    );
  }, [user, role, getToken, refreshRole]);

  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="panel" aria-labelledby="sys-title">
      <div className="panel-head">
        <h2 id="sys-title">System check</h2>
        <button type="button" className="btn btn-quiet" onClick={run}>Run again</button>
      </div>
      {!results ? (
        <p className="muted">Checking…</p>
      ) : (
        <ul className="checks">
          {results.map((r) => (
            <li key={r.id} className={r.ok ? "check pass" : "check fail"}>
              <span className="check-mark">{r.ok ? "PASS" : "FAIL"}</span>
              <span className="check-label">{r.label}</span>
              <span className="check-detail">{r.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
