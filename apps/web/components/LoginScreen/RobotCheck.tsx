"use client";

import { useCallback, useEffect, useState } from "react";
import { apiBase } from "@/lib/auth/session";

export const RobotCheck = ({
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
    <div className="rounded-[12px] border border-line bg-[var(--fill-muted)] px-3 py-3">
      <p className="m-0 text-[13px] text-ink">{prompt}</p>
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
        <p className="mt-2 mb-0 text-[12px] text-ok">
          You’re verified — continue below.
        </p>
      )}
      {error && !verified && (
        <p className="mt-2 mb-0 text-[12px] text-danger">{error}</p>
      )}
    </div>
  );
};
