"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { apiBase } from "@/lib/auth/session";

type AuthMode = "signin" | "signup";

export const LoginScreen = () => {
  const {
    configured,
    googleConfigured,
    linkedInConfigured,
    busy,
    error,
    startGoogleLogin,
    startLinkedInLogin,
    loginWithPassword,
    registerWithPassword,
    clearError,
  } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [signinCaptchaToken, setSigninCaptchaToken] = useState("");
  const [signupCaptchaToken, setSignupCaptchaToken] = useState("");
  const [signinCaptchaKey, setSigninCaptchaKey] = useState(0);
  const [signupCaptchaKey, setSignupCaptchaKey] = useState(0);

  useEffect(() => {
    if (!error) return;
    toast.error(error);
    clearError();
  }, [error, toast, clearError]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    clearError();
    setPassword("");
    setConfirmPassword("");
    setSigninCaptchaToken("");
    setSignupCaptchaToken("");
    setSigninCaptchaKey((k) => k + 1);
    setSignupCaptchaKey((k) => k + 1);
  };

  const onSignIn = async (event: FormEvent) => {
    event.preventDefault();
    clearError();

    if (!identifier.trim()) {
      toast.error("Please enter your email or username.");
      return;
    }
    if (!password) {
      toast.error("Please enter your password.");
      return;
    }
    if (!signinCaptchaToken) {
      toast.error("Please complete the robot check.");
      return;
    }

    try {
      await loginWithPassword({
        identifier: identifier.trim(),
        password,
        captchaToken: signinCaptchaToken,
      });
      setSigninCaptchaToken("");
      setSigninCaptchaKey((k) => k + 1);
    } catch {
      setSigninCaptchaToken("");
      setSigninCaptchaKey((k) => k + 1);
    }
  };

  const onSignUp = async (event: FormEvent) => {
    event.preventDefault();
    clearError();

    if (!firstName.trim()) {
      toast.error("Please enter your first name.");
      return;
    }
    if (!lastName.trim()) {
      toast.error("Please enter your last name.");
      return;
    }
    if (!email.trim()) {
      toast.error("Please enter your email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!username.trim()) {
      toast.error("Please choose a username.");
      return;
    }
    if (username.trim().length < 3) {
      toast.error("Username must be at least 3 characters.");
      return;
    }
    if (!/^[a-zA-Z0-9._]+$/.test(username.trim())) {
      toast.error(
        "Username may only contain letters, numbers, dots, and underscores."
      );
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
    if (!signupCaptchaToken) {
      toast.error("Please complete the robot check.");
      return;
    }

    try {
      await registerWithPassword({
        email: email.trim(),
        username: username.trim(),
        password,
        confirmPassword,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        captchaToken: signupCaptchaToken,
      });
      toast.success("Account created — you’re signed in.");
      setSignupCaptchaToken("");
      setSignupCaptchaKey((k) => k + 1);
    } catch {
      setSignupCaptchaToken("");
      setSignupCaptchaKey((k) => k + 1);
    }
  };

  return (
    <div className="surface-atmosphere fixed inset-0 z-50 flex items-center justify-center overflow-y-auto py-8">
      <div
        aria-hidden
        className="surface-atmosphere-grid pointer-events-none absolute inset-0"
      />

      <main className="relative z-10 mx-4 w-full max-w-[420px] rounded-[16px] border border-line bg-panel px-7 py-8 shadow-[0_1px_2px_#0000000a,0_28px_56px_-28px_#1a274066]">
        <p className="m-0 font-mono text-[11px] tracking-[0.08em] text-accent uppercase">
          Gantt Timelines
        </p>
        <h1 className="mt-2 mb-0 text-[26px] leading-tight tracking-[-0.03em] text-ink [font-weight:680]">
          {mode === "signin" ? "Sign in to continue" : "Create your account"}
        </h1>
        <p className="mt-2 mb-0 text-[14px] leading-relaxed text-muted">
          {mode === "signin"
            ? "Sign in with email and password, or continue with Google or LinkedIn."
            : "Register with your details. You’ll be signed in automatically afterward."}
        </p>

        <div
          className="mt-5 grid grid-cols-2 gap-1 rounded-lg border border-line bg-[#f4f6f9] p-1"
          role="tablist"
          aria-label="Authentication mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            className={`rounded-md px-3 py-2 text-[13px] transition-colors ${
              mode === "signin"
                ? "bg-panel text-ink shadow-sm [font-weight:600]"
                : "bg-transparent text-muted hover:text-ink"
            }`}
            onClick={() => switchMode("signin")}
            disabled={busy}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className={`rounded-md px-3 py-2 text-[13px] transition-colors ${
              mode === "signup"
                ? "bg-panel text-ink shadow-sm [font-weight:600]"
                : "bg-transparent text-muted hover:text-ink"
            }`}
            onClick={() => switchMode("signup")}
            disabled={busy}
          >
            Sign up
          </button>
        </div>

        {mode === "signin" ? (
          <form
            className="mt-5 flex flex-col gap-3"
            onSubmit={onSignIn}
            noValidate
          >
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Email or username
              </span>
              <input
                className="field-input"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Password
              </span>
              <input
                className="field-input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </label>
            <RobotCheck
              key={signinCaptchaKey}
              disabled={busy}
              onTokenChange={setSigninCaptchaToken}
            />
            <button
              type="submit"
              className="btn btn-primary mt-1 w-full py-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-70"
              disabled={busy || !signinCaptchaToken}
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        ) : (
          <form
            className="mt-5 flex flex-col gap-3"
            onSubmit={onSignUp}
            noValidate
          >
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                  First name
                </span>
                <input
                  className="field-input"
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="block">
                <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                  Last name
                </span>
                <input
                  className="field-input"
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  disabled={busy}
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Email
              </span>
              <input
                className="field-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Username
              </span>
              <input
                className="field-input"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Password
              </span>
              <input
                className="field-input"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
                Confirm password
              </span>
              <input
                className="field-input"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={busy}
              />
            </label>
            <RobotCheck
              key={signupCaptchaKey}
              disabled={busy}
              onTokenChange={setSignupCaptchaToken}
            />
            <button
              type="submit"
              className="btn btn-primary mt-1 w-full py-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-70"
              disabled={busy || !signupCaptchaToken}
            >
              {busy ? "Creating account…" : "Create account"}
            </button>
          </form>
        )}

        {mode === "signin" && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-line" />
              <span className="text-[11px] uppercase tracking-[0.06em] text-muted">
                Or continue with
              </span>
              <div className="h-px flex-1 bg-line" />
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                className="btn btn-primary flex w-full items-center justify-center gap-2.5 py-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-70"
                disabled={busy || !googleConfigured}
                onClick={() => startGoogleLogin()}
              >
                <GoogleMark />
                Continue with Google
              </button>

              <button
                type="button"
                className="btn btn-ghost flex w-full items-center justify-center gap-2.5 border border-line py-3 text-[14px] disabled:cursor-not-allowed disabled:opacity-70"
                disabled={busy || !linkedInConfigured}
                onClick={() => startLinkedInLogin()}
              >
                <LinkedInMark />
                Continue with LinkedIn
              </button>
            </div>
          </>
        )}

        {mode === "signin" && !configured && (
          <div className="mt-4 rounded-lg border border-line bg-[#f4f6f9] px-3 py-2.5 text-[12px] leading-snug text-muted">
            <p className="m-0">
              SSO is optional. You can sign in with email and password, or add
              Google/LinkedIn OAuth credentials and restart{" "}
              <code className="font-mono text-[11px]">npm run dev</code>.
            </p>
          </div>
        )}

        <p className="mt-6 mb-0 text-center text-[11px] text-muted">
          {mode === "signin" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 text-[11px] text-accent underline-offset-2 hover:underline"
                onClick={() => switchMode("signup")}
                disabled={busy}
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 text-[11px] text-accent underline-offset-2 hover:underline"
                onClick={() => switchMode("signin")}
                disabled={busy}
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </main>
    </div>
  );
};

const RobotCheck = ({
  disabled,
  onTokenChange,
}: {
  disabled: boolean;
  onTokenChange: (token: string) => void;
}) => {
  const [prompt, setPrompt] = useState("Loading robot check…");
  const [challengeToken, setChallengeToken] = useState("");
  const [answer, setAnswer] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChallenge = useCallback(async () => {
    setBusy(true);
    setError(null);
    setVerified(false);
    setAnswer("");
    onTokenChange("");
    try {
      const res = await fetch(`${apiBase()}/auth/captcha/challenge`, {
        credentials: "include",
      });
      const body = (await res.json().catch(() => null)) as {
        challengeToken?: string;
        prompt?: string;
        message?: string | string[];
      } | null;
      if (!res.ok || !body?.challengeToken || !body.prompt) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message;
        throw new Error(msg || "Could not load robot check");
      }
      setChallengeToken(body.challengeToken);
      setPrompt(body.prompt);
    } catch (err) {
      setPrompt("Robot check unavailable");
      setError(err instanceof Error ? err.message : "Robot check failed to load");
    } finally {
      setBusy(false);
    }
  }, [onTokenChange]);

  useEffect(() => {
    void loadChallenge();
  }, [loadChallenge]);

  const onVerify = async () => {
    if (!challengeToken) {
      setError("Robot check is not ready yet.");
      return;
    }
    if (!answer.trim()) {
      setError("Please answer the question.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase()}/auth/captcha/solve`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeToken,
          answer: answer.trim(),
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        captchaToken?: string;
        message?: string | string[];
      } | null;
      if (!res.ok || !body?.captchaToken) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message;
        throw new Error(msg || "Robot check failed");
      }
      setVerified(true);
      onTokenChange(body.captchaToken);
    } catch (err) {
      setVerified(false);
      onTokenChange("");
      setError(err instanceof Error ? err.message : "Robot check failed");
      void loadChallenge();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-line bg-[#f4f6f9] px-3 py-3">
      <p className="m-0 text-[11px] font-semibold uppercase tracking-[.04em] text-muted">
        Robot check
      </p>
      <p className="mt-1 mb-0 text-[13px] text-ink">{prompt}</p>
      <div className="mt-2 flex gap-2">
        <input
          className="field-input flex-1"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Your answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          disabled={disabled || busy || verified || !challengeToken}
          aria-label="Robot check answer"
        />
        <button
          type="button"
          className="btn btn-ghost shrink-0 border border-line px-3 text-[13px] disabled:cursor-not-allowed disabled:opacity-70"
          onClick={() => void onVerify()}
          disabled={disabled || busy || verified || !challengeToken}
        >
          {verified ? "Verified" : busy ? "Checking…" : "Verify"}
        </button>
      </div>
      {verified && (
        <p className="mt-2 mb-0 text-[12px] text-[#0f7b4a]">
          You’re verified — continue below.
        </p>
      )}
      {error && !verified && (
        <p className="mt-2 mb-0 text-[12px] text-[#b42318]">{error}</p>
      )}
    </div>
  );
};

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 16.1 19 13 24 13c3.1 0 5.8 1.1 8 3l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.8 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.2-3.5 5.7-6.5 7.1l.1.1 6.2 5.2C36.7 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.5z"
    />
  </svg>
);

const LinkedInMark = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
    <path
      fill="#0A66C2"
      d="M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22 0H2C.9 0 0 .9 0 2v20c0 1.1.9 2 2 2h20c1.1 0 2-.9 2-2V2c0-1.1-.9-2-2-2z"
    />
  </svg>
);
