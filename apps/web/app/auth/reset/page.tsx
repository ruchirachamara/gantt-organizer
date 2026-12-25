"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toast";
import { RobotCheck } from "@/components/LoginScreen/RobotCheck";
import { SceneBackdrop } from "@/components/Look/SceneBackdrop";
import { apiBase } from "@/lib/auth/session";

const RESET_TOKEN_KEY = "gantt-password-reset";

const readStoredResetToken = (): string => {
  try {
    return sessionStorage.getItem(RESET_TOKEN_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
};

const storeResetToken = (token: string) => {
  try {
    sessionStorage.setItem(RESET_TOKEN_KEY, token);
  } catch {
    /* private mode */
  }
};

const clearResetToken = () => {
  try {
    sessionStorage.removeItem(RESET_TOKEN_KEY);
  } catch {
    /* private mode */
  }
};

export default function ResetPasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("token")?.trim() ?? "";
    if (fromQuery) {
      storeResetToken(fromQuery);
      window.history.replaceState({}, "", "/auth/reset");
    }
    const next = fromQuery || readStoredResetToken();
    setToken(next);
    setReady(true);
    if (!next) {
      toast.error("This reset link is missing or invalid.");
    }
  }, [toast]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) {
      toast.error("This reset link is missing or invalid.");
      return;
    }
    if (!password) {
      toast.error("Please enter a password.");
      return;
    }
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (!confirmPassword) {
      toast.error("Please confirm your password.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (!captchaToken) {
      toast.error("Please complete the robot check.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`${apiBase()}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password,
          confirmPassword,
          captchaToken,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      if (!res.ok) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message;
        throw new Error(msg || "Could not reset the password");
      }
      clearResetToken();
      toast.success("Password updated. Sign in with your new password.");
      router.replace("/");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not reset the password";
      toast.error(message);
      if (/invalid or has expired/i.test(message)) {
        clearResetToken();
        setToken("");
      }
      setCaptchaToken("");
      setCaptchaKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page look-3d surface-atmosphere fixed inset-0 z-50 flex items-center justify-center overflow-y-auto py-8">
      <SceneBackdrop />
      <div className="auth-glow auth-glow-a" aria-hidden />
      <div className="auth-glow auth-glow-b" aria-hidden />
      <main className="auth-card">
        <div className="auth-copy">
          <p className="m-0 font-mono text-[11px] tracking-[0.08em] text-accent uppercase">
            Gantt Timelines
          </p>
          <h1 className="auth-title mt-2">Choose a new password</h1>
          <p className="auth-subtitle">
            {ready && !token
              ? "This reset link is missing or invalid."
              : "Enter a new password for your account"}
          </p>
        </div>

        <form className="auth-form mt-5" onSubmit={onSubmit} noValidate>
          <label className="auth-field">
            <span className="auth-field-icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path
                  fill="currentColor"
                  d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"
                />
              </svg>
            </span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password"
              aria-label="New password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy || !token}
            />
          </label>
          <label className="auth-field">
            <span className="auth-field-icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path
                  fill="currentColor"
                  d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"
                />
              </svg>
            </span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Confirm password"
              aria-label="Confirm password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={busy || !token}
            />
          </label>
          <RobotCheck
            key={captchaKey}
            disabled={busy || !token}
            onTokenChange={setCaptchaToken}
          />
          <button
            type="submit"
            className="auth-submit"
            disabled={busy || !token || !captchaToken}
          >
            {busy ? "Updating…" : "Update password"}
          </button>
        </form>

        <p className="auth-switch">
          <button type="button" onClick={() => router.replace("/")}>
            Back to sign in
          </button>
        </p>
      </main>
    </div>
  );
}
