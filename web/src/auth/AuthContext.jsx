import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword,
  signOut as firebaseSignOut, updateProfile,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebase } from "../firebase.js";

export const AuthContext = createContext(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

/** Role comes from the token's custom claim, which only the server's Admin SDK can set. */
async function readRole(user, forceRefresh) {
  const result = await user.getIdTokenResult(forceRefresh);
  return result.claims.admin === true ? "admin" : "customer";
}

export function AuthProvider({ children }) {
  const { auth, db } = getFirebase();
  const [state, setState] = useState({ user: null, role: "customer", loading: true });

  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        if (!user) return setState({ user: null, role: "customer", loading: false });
        // Force a refresh so a role granted since the last sign-in is picked up.
        const role = await readRole(user, true).catch(() => "customer");
        setState({ user, role, loading: false });
      }),
    [auth]
  );

  const signIn = useCallback((email, password) => signInWithEmailAndPassword(auth, email, password), [auth]);

  const signUp = useCallback(
    async (name, email, password) => {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      if (name) await updateProfile(user, { displayName: name }).catch(() => {});
      // The profile document is a convenience; failing to write it must not block the new account.
      await setDoc(doc(db, "users", user.uid), { email, displayName: name || "", createdAt: serverTimestamp() }).catch(
        (error) => console.warn("Could not write the profile document:", error.code || error.message)
      );
    },
    [auth, db]
  );

  const refreshRole = useCallback(async () => {
    if (!auth.currentUser) return null;
    const role = await readRole(auth.currentUser, true);
    setState((s) => ({ ...s, role }));
    return role;
  }, [auth]);

  const value = useMemo(
    () => ({
      ...state, signIn, signUp, refreshRole,
      signOut: () => firebaseSignOut(auth),
      getToken: () => state.user.getIdToken(),
    }),
    [state, signIn, signUp, refreshRole]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
