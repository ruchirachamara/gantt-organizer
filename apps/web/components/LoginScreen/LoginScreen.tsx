"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useToast } from "@/components/Toast";
import { apiBase } from "@/lib/auth/session";
import { RobotCheck } from "./RobotCheck";
import { SceneBackdrop } from "@/components/Look/SceneBackdrop";

type AuthMode = "signin" | "signup" | "forgot";

const MailIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      fill="currentColor"
      d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5L4 8V6l8 5 8-5v2z"
    />
  </svg>
);

const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      fill="currentColor"
      d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"
    />
  </svg>
);

const UserIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      fill="currentColor"
      d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"
    />
  </svg>
);

const EyeIcon = ({ off }: { off?: boolean }) =>
  off ? (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 6.5c2.8 0 5.3 1.5 6.8 3.8L21 8.9C19.1 6 15.8 4 12 4S4.9 6 3 8.9l1.4 1.4C6.7 8 9.2 6.5 12 6.5zm9.2 13.1L4.4 2.8 3 4.2l3.1 3.1C4.4 8.6 3 10.1 2 12c1.9 3.7 5.7 6.2 10 6.2 1.5 0 2.9-.3 4.2-.9l3.6 3.6 1.4-1.3zM12 16.2A4.2 4.2 0 0 1 7.8 12c0-.6.1-1.1.3-1.6l5.5 5.5c-.5.2-1 .3-1.6.3zm7.7-1.6-2.3-2.3c.1-.4.2-.8.2-1.3A4.2 4.2 0 0 0 12 6.8c-.4 0-.8.1-1.2.2L8.5 4.7C9.6 4.3 10.8 4 12 4c4.3 0 8.1 2.5 10 6.2-.6 1.2-1.4 2.3-2.3 3.4z"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        fill="currentColor"
        d="M12 6a9.8 9.8 0 0 0-9.5 6A9.8 9.8 0 0 0 12 18a9.8 9.8 0 0 0 9.5-6A9.8 9.8 0 0 0 12 6zm0 10a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2.2A1.8 1.8 0 1 0 12 10a1.8 1.8 0 0 0 0 3.8z"
      />
    </svg>
  );

const AuthField = ({
  icon,
  trailing,
  ...inputProps
}: {
  icon: ReactNode;
  trailing?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="auth-field">
    <span className="auth-field-icon">{icon}</span>
    <input {...inputProps} />
    {trailing}
  </label>
);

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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [signinCaptchaToken, setSigninCaptchaToken] = useState("");
  const [signupCaptchaToken, setSignupCaptchaToken] = useState("");
  const [forgotCaptchaToken, setForgotCaptchaToken] = useState("");
  const [signinCaptchaKey, setSigninCaptchaKey] = useState(0);
  const [signupCaptchaKey, setSignupCaptchaKey] = useState(0);
  const [forgotCaptchaKey, setForgotCaptchaKey] = useState(0);
  const [devResetUrl, setDevResetUrl] = useState("");
  const [shake, setShake] = useState(false);

  const bumpShake = () => {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  };

  useEffect(() => {
    if (!error) return;
    toast.error(error);
    bumpShake();
    clearError();
  }, [error, toast, clearError]);

  const fail = (message: string) => {
    toast.error(message);
    bumpShake();
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    clearError();
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirm(false);
    setSigninCaptchaToken("");
    setSignupCaptchaToken("");
    setForgotCaptchaToken("");
    setSigninCaptchaKey((k) => k + 1);
    setSignupCaptchaKey((k) => k + 1);
    setForgotCaptchaKey((k) => k + 1);
    setDevResetUrl("");
  };

  const onSignIn = async (event: FormEvent) => {
    event.preventDefault();
    clearError();

    if (!identifier.trim()) {
      fail("Please enter your email or username.");
      return;
    }
    if (!password) {
      fail("Please enter your password.");
      return;
    }
    if (!signinCaptchaToken) {
      fail("Please complete the robot check.");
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
      fail("Please enter your first name.");
      return;
    }
    if (!lastName.trim()) {
      fail("Please enter your last name.");
      return;
    }
    if (!email.trim()) {
      fail("Please enter your email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      fail("Please enter a valid email address.");
      return;
    }
    if (!username.trim()) {
      fail("Please choose a username.");
      return;
    }
    if (username.trim().length < 3) {
      fail("Username must be at least 3 characters.");
      return;
    }
    if (!/^[a-zA-Z0-9._]+$/.test(username.trim())) {
      fail("Username may only contain letters, numbers, dots, and underscores.");
      return;
    }
    if (!password) {
      fail("Please enter a password.");
      return;
    }
    if (password.length < 8) {
      fail("Password must be at least 8 characters.");
      return;
    }
    if (!confirmPassword) {
      fail("Please confirm your password.");
      return;
    }
    if (password !== confirmPassword) {
      fail("Passwords do not match.");
      return;
    }
    if (!signupCaptchaToken) {
      fail("Please complete the robot check.");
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

  const onForgot = async (event: FormEvent) => {
    event.preventDefault();
    clearError();
    setDevResetUrl("");

    if (!identifier.trim()) {
      fail("Please enter your email or username.");
      return;
    }
    if (!forgotCaptchaToken) {
      fail("Please complete the robot check.");
      return;
    }

    try {
      const res = await fetch(`${apiBase()}/auth/forgot-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          captchaToken: forgotCaptchaToken,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        message?: string | string[];
        resetUrl?: string;
      } | null;
      if (!res.ok) {
        const msg = Array.isArray(body?.message)
          ? body.message.join(", ")
          : body?.message;
        throw new Error(msg || "Could not start a password reset");
      }
      toast.success(
        typeof body?.message === "string"
          ? body.message
          : "If an account exists for that email or username, a reset link is on its way."
      );
      if (body?.resetUrl) setDevResetUrl(body.resetUrl);
      setForgotCaptchaToken("");
      setForgotCaptchaKey((k) => k + 1);
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not start a password reset");
      setForgotCaptchaToken("");
      setForgotCaptchaKey((k) => k + 1);
    }
  };

  return (
    <div className="auth-page look-3d surface-atmosphere fixed inset-0 z-50 flex items-center justify-center overflow-y-auto py-8">
      <SceneBackdrop />
      <div className="auth-glow auth-glow-a" aria-hidden />
      <div className="auth-glow auth-glow-b" aria-hidden />

      <main className={`auth-card${busy ? " is-busy" : ""}${shake ? " has-error" : ""}`}>
        <div className="auth-avatar" aria-hidden>
          <AvatarIcon />
        </div>
        <div className="auth-copy">
          <p className="m-0 font-mono text-[11px] tracking-[0.08em] text-accent uppercase">
            Gantt Timelines
          </p>
          <h1 className="auth-title mt-2">
            {mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : "Forgot password"}
          </h1>
          <p className="auth-subtitle">
            {mode === "signin"
              ? "Welcome back, please sign in"
              : mode === "signup"
                ? "Register with your details to get started"
                : "Enter the email or username for your account"}
          </p>
        </div>

        {mode !== "forgot" && (
        <div
          className="auth-tablist"
          role="tablist"
          aria-label="Authentication mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            className="auth-tab"
            onClick={() => switchMode("signin")}
            disabled={busy}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            className="auth-tab"
            onClick={() => switchMode("signup")}
            disabled={busy}
          >
            Sign up
          </button>
        </div>
        )}

        {mode === "forgot" ? (
          <form className="auth-form mt-5" onSubmit={onForgot} noValidate>
            <AuthField
              icon={<UserIcon />}
              type="text"
              autoComplete="username"
              placeholder="Email or username"
              aria-label="Email or username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={busy}
            />
            <RobotCheck
              key={forgotCaptchaKey}
              disabled={busy}
              onTokenChange={setForgotCaptchaToken}
            />
            <button
              type="submit"
              className="auth-submit"
              disabled={busy || !forgotCaptchaToken}
            >
              Send reset link
            </button>
            {devResetUrl && (
              <p className="m-0 text-center text-[12px] text-muted">
                Local reset link:{" "}
                <a className="text-accent underline-offset-2 hover:underline" href={devResetUrl}>
                  Choose a new password
                </a>
              </p>
            )}
          </form>
        ) : mode === "signin" ? (
          <form
            className="auth-form mt-5"
            onSubmit={onSignIn}
            noValidate
          >
            <AuthField
              icon={<UserIcon />}
              type="text"
              autoComplete="username"
              placeholder="Email or username"
              aria-label="Email or username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              disabled={busy}
            />
            <AuthField
              icon={<LockIcon />}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Password"
              aria-label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              trailing={
                <button
                  className="auth-eye"
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon off={showPassword} />
                </button>
              }
            />
            <div className="auth-row">
              <button
                type="button"
                className="auth-forgot"
                onClick={() => switchMode("forgot")}
                disabled={busy}
              >
                Forgot password?
              </button>
            </div>
            <RobotCheck
              key={signinCaptchaKey}
              disabled={busy}
              onTokenChange={setSigninCaptchaToken}
            />
            <button
              type="submit"
              className="auth-submit"
              disabled={busy || !signinCaptchaToken}
            >
              {busy ? (
                <>
                  <span className="auth-spinner" aria-hidden />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        ) : (
          <form
            className="auth-form mt-5"
            onSubmit={onSignUp}
            noValidate
          >
            <div className="grid grid-cols-2 gap-2.5">
              <AuthField
                icon={<UserIcon />}
                type="text"
                autoComplete="given-name"
                placeholder="First name"
                aria-label="First name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={busy}
              />
              <AuthField
                icon={<UserIcon />}
                type="text"
                autoComplete="family-name"
                placeholder="Last name"
                aria-label="Last name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={busy}
              />
            </div>
            <AuthField
              icon={<MailIcon />}
              type="email"
              autoComplete="email"
              placeholder="Email address"
              aria-label="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
            <AuthField
              icon={<UserIcon />}
              type="text"
              autoComplete="username"
              placeholder="Username"
              aria-label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
            />
            <AuthField
              icon={<LockIcon />}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Password"
              aria-label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              trailing={
                <button
                  className="auth-eye"
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon off={showPassword} />
                </button>
              }
            />
            <AuthField
              icon={<LockIcon />}
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Confirm password"
              aria-label="Confirm password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={busy}
              trailing={
                <button
                  className="auth-eye"
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                >
                  <EyeIcon off={showConfirm} />
                </button>
              }
            />
            <RobotCheck
              key={signupCaptchaKey}
              disabled={busy}
              onTokenChange={setSignupCaptchaToken}
            />
            <button
              type="submit"
              className="auth-submit"
              disabled={busy || !signupCaptchaToken}
            >
              {busy ? (
                <>
                  <span className="auth-spinner" aria-hidden />
                  Creating account…
                </>
              ) : (
                "Create account"
              )}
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
                className="auth-sso auth-sso-google"
                disabled={busy || !googleConfigured}
                onClick={() => startGoogleLogin()}
              >
                <GoogleMark />
                Continue with Google
              </button>

              <button
                type="button"
                className="auth-sso auth-sso-linkedin"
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
          <div className="mt-4 rounded-lg border border-line bg-[var(--fill-muted)] px-3 py-2.5 text-[12px] leading-snug text-muted">
            <p className="m-0">
              SSO is optional. You can sign in with email and password, or add
              Google/LinkedIn OAuth credentials and restart{" "}
              <code className="font-mono text-[11px]">npm run dev</code>.
            </p>
          </div>
        )}

        <p className="auth-switch">
          {mode === "forgot" ? (
            <>
              Remembered it?{" "}
              <button
                type="button"
                onClick={() => switchMode("signin")}
                disabled={busy}
              >
                Back to sign in
              </button>
            </>
          ) : mode === "signin" ? (
            <>
              No account?{" "}
              <button
                type="button"
                onClick={() => switchMode("signup")}
                disabled={busy}
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already registered?{" "}
              <button
                type="button"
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

const AvatarIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden>
    <path
      fill="currentColor"
      d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v.8h19.2v-.8c0-3.2-6.4-4.8-9.6-4.8z"
    />
  </svg>
);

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
