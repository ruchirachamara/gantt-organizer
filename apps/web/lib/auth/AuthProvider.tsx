"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  clearLegacySessionStorage,
  googleLoginUrl,
  isGoogleConfigured,
  isLinkedInConfigured,
  isSsoConfigured,
  linkedInLoginUrl,
  postLogin,
  postRegister,
  tryRefreshSession,
  type AuthUser,
  type LoginInput,
  type RegisterInput,
} from "./session";

type AuthContextValue = {
  user: AuthUser | null;
  ready: boolean;
  /** True when at least one SSO provider is configured on the web app. */
  configured: boolean;
  googleConfigured: boolean;
  linkedInConfigured: boolean;
  busy: boolean;
  error: string | null;
  /** Nest-owned Google OAuth redirect. */
  startGoogleLogin: () => void;
  /** Nest-owned LinkedIn OAuth redirect. */
  startLinkedInLogin: () => void;
  /** Finish login after Nest redirects back with a one-time code. */
  exchangeLoginCode: (code: string) => Promise<void>;
  /** Email/username + password. */
  loginWithPassword: (input: LoginInput) => Promise<void>;
  /** Create a local account and establish a session. */
  registerWithPassword: (input: RegisterInput) => Promise<void>;
  signOut: () => void;
  clearError: () => void;
  setErrorMessage: (message: string) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const loadSessionUser = async (): Promise<AuthUser | null> => {
  const me = await apiFetch("/auth/me");
  if (me.ok) {
    const body = (await me.json()) as { user?: AuthUser };
    if (body.user?.id) return body.user;
  }

  // Access cookie may have expired — try refresh once, then re-check /me.
  if (me.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      const retry = await apiFetch("/auth/me");
      if (retry.ok) {
        const body = (await retry.json()) as { user?: AuthUser };
        if (body.user?.id) return body.user;
      }
    }
  }
  return null;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const googleConfigured = isGoogleConfigured();
  const linkedInConfigured = isLinkedInConfigured();
  const configured = isSsoConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    clearLegacySessionStorage();

    void loadSessionUser()
      .then((next) => setUser(next))
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, []);

  const startGoogleLogin = useCallback(() => {
    if (!googleConfigured) {
      setError(
        "Add NEXT_PUBLIC_GOOGLE_CLIENT_ID on the web app and GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on the API."
      );
      return;
    }
    setBusy(true);
    setError(null);
    // Same-origin /api/auth/google → Nest /auth/google → Google redirect.
    window.location.assign(googleLoginUrl());
  }, [googleConfigured]);

  const startLinkedInLogin = useCallback(() => {
    if (!linkedInConfigured) {
      setError(
        "Add NEXT_PUBLIC_LINKEDIN_CLIENT_ID on the web app and LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET on the API."
      );
      return;
    }
    setBusy(true);
    setError(null);
    // Same-origin /api/auth/linkedin → Nest /auth/linkedin → LinkedIn redirect.
    window.location.assign(linkedInLoginUrl());
  }, [linkedInConfigured]);

  const exchangeLoginCode = useCallback(async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/auth/exchange", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      const body = (await res.json().catch(() => null)) as {
        user?: AuthUser;
        message?: string | string[];
      } | null;
      if (!res.ok || !body?.user) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message;
        throw new Error(msg || "Login exchange failed");
      }
      clearLegacySessionStorage();
      setUser(body.user);
    } catch (err) {
      // Recover if a prior Strict Mode exchange already set the cookie.
      try {
        const recovered = await loadSessionUser();
        if (recovered) {
          setUser(recovered);
          setBusy(false);
          return;
        }
      } catch {
        /* ignore */
      }
      setUser(null);
      setError(err instanceof Error ? err.message : "Sign-in failed");
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const loginWithPassword = useCallback(async (input: LoginInput) => {
    setBusy(true);
    setError(null);
    try {
      const { user: next } = await postLogin(input);
      clearLegacySessionStorage();
      setUser(next);
    } catch (err) {
      setUser(null);
      const message =
        err instanceof Error ? err.message : "Sign-in failed";
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const registerWithPassword = useCallback(async (input: RegisterInput) => {
    setBusy(true);
    setError(null);
    try {
      const { user: next } = await postRegister(input);
      clearLegacySessionStorage();
      setUser(next);
    } catch (err) {
      setUser(null);
      const message =
        err instanceof Error ? err.message : "Registration failed";
      setError(message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(() => {
    clearLegacySessionStorage();
    setUser(null);
    setError(null);
    void apiFetch("/auth/logout", { method: "POST" }).catch(() => {
      /* cookie clear is best-effort */
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      configured,
      googleConfigured,
      linkedInConfigured,
      busy,
      error,
      startGoogleLogin,
      startLinkedInLogin,
      exchangeLoginCode,
      loginWithPassword,
      registerWithPassword,
      signOut,
      clearError: () => setError(null),
      setErrorMessage: (message: string) => setError(message),
    }),
    [
      user,
      ready,
      configured,
      googleConfigured,
      linkedInConfigured,
      busy,
      error,
      startGoogleLogin,
      startLinkedInLogin,
      exchangeLoginCode,
      loginWithPassword,
      registerWithPassword,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
