"use client";
import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInAnonymously,
  signInWithCredential,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Toaster } from "sonner";
import { auth, firebaseConfigured } from "@/lib/firebase";

interface AuthState {
  user: User | null;
  ready: boolean;
  error: string | null;
  name: string;
  setName: (n: string) => Promise<void>;
  /** Upgrade the guest account to Google (keeps the same uid, so trips stay). */
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthCtx = createContext<AuthState>({ user: null, ready: false, error: null, name: "", setName: async () => {}, signInWithGoogle: async () => {}, signOutUser: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(firebaseConfigured ? null : "not-configured");
  const [name, setNameState] = useState("");

  useEffect(() => {
    if (!firebaseConfigured) {
      setReady(true);
      return;
    }
    const a = auth();
    return onAuthStateChanged(a, async (u) => {
      if (!u) {
        try {
          await signInAnonymously(a);
        } catch (e) {
          setError((e as { code?: string }).code ?? "auth-failed");
          setReady(true);
        }
        return;
      }
      setUser(u);
      setNameState(u.displayName || localStorage.getItem("ts-name") || "");
      setReady(true);
    });
  }, []);

  const setName = useCallback(
    async (n: string) => {
      const clean = n.trim().slice(0, 40);
      localStorage.setItem("ts-name", clean);
      setNameState(clean);
      if (user) await updateProfile(user, { displayName: clean }).catch(() => {});
    },
    [user],
  );

  const signInWithGoogle = useCallback(async () => {
    const a = auth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cur = a.currentUser;
    try {
      if (cur?.isAnonymous) {
        // Link keeps the guest uid, so every trip joined as a guest stays yours.
        const res = await linkWithPopup(cur, provider);
        const g = res.user.providerData.find((p) => p.providerId === "google.com");
        if (!res.user.displayName && g?.displayName) await updateProfile(res.user, { displayName: g.displayName });
        await res.user.reload();
        setUser(a.currentUser);
        setNameState(a.currentUser?.displayName || name);
      }
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/credential-already-in-use" || code === "auth/email-already-in-use") {
        // This Google account was used before on another device: switch to it.
        const cred = GoogleAuthProvider.credentialFromError(e as never);
        if (cred) {
          const res = await signInWithCredential(a, cred);
          setUser(res.user);
          setNameState(res.user.displayName || name);
          return;
        }
      }
      throw e;
    }
  }, [name]);

  const signOutUser = useCallback(async () => {
    localStorage.removeItem("ts-name");
    setNameState("");
    await signOut(auth()); // the auth listener signs back in as a fresh guest
  }, []);

  const value = useMemo(() => ({ user, ready, error, name, setName, signInWithGoogle, signOutUser }), [user, ready, error, name, setName, signInWithGoogle, signOutUser]);
  return (
    <AuthCtx.Provider value={value}>
      {children}
      <Toaster
        position="bottom-center"
        offset={88}
        mobileOffset={88}
        toastOptions={{
          style: {
            background: "var(--ink)",
            color: "var(--bg)",
            border: "none",
            borderRadius: 12,
            fontFamily: "var(--font-sans)",
          },
        }}
      />
    </AuthCtx.Provider>
  );
}
