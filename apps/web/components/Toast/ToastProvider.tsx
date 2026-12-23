"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastTone = "error" | "success" | "info";

type ToastItem = {
  id: string;
  message: string;
  tone: ToastTone;
};

type ToastApi = {
  push: (message: string, tone?: ToastTone) => void;
  error: (message: string) => void;
  success: (message: string) => void;
  info: (message: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const AUTO_DISMISS_MS = 4200;

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const itemsRef = useRef<ToastItem[]>([]);
  const timersRef = useRef(new Map<string, number>());

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const clearTimer = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer != null) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      window.clearTimeout(timer);
    }
    timersRef.current.clear();
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const dismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      setItems((prev) => prev.filter((t) => t.id !== id));
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      const timer = window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [clearTimer, dismiss]
  );

  const push = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const trimmed = message.trim();
      if (!trimmed) return;

      const existing = itemsRef.current.find(
        (t) => t.message === trimmed && t.tone === tone
      );
      if (existing) {
        // Same toast already showing — refresh timer, don't stack copies.
        scheduleDismiss(existing.id);
        return;
      }

      clearAllTimers();
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const next = [{ id, message: trimmed, tone }];
      itemsRef.current = next;
      setItems(next);
      scheduleDismiss(id);
    },
    [clearAllTimers, scheduleDismiss]
  );

  const api = useMemo<ToastApi>(
    () => ({
      push,
      error: (message) => push(message, "error"),
      success: (message) => push(message, "success"),
      info: (message) => push(message, "info"),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[200] flex flex-col items-center gap-2 px-4 pt-[max(16px,env(safe-area-inset-top))]"
        aria-live="polite"
        aria-relevant="additions"
      >
        {items.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`toast-item pointer-events-auto flex w-full max-w-[400px] items-start gap-2.5 rounded-[12px] border px-3.5 py-3 text-[13px] leading-snug shadow-[var(--shadow-panel)] ${toneClass(toast.tone)}`}
          >
            <ToneIcon tone={toast.tone} />
            <p className="m-0 min-w-0 flex-1 pt-px">{toast.message}</p>
            <button
              type="button"
              className="toast-dismiss -mr-1 -mt-0.5 shrink-0 cursor-pointer border-0 bg-transparent px-1.5 py-0.5 text-[16px] leading-none opacity-55 hover:opacity-100"
              aria-label="Dismiss"
              onClick={() => dismiss(toast.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
};

const toneClass = (tone: ToastTone): string => {
  switch (tone) {
    case "error":
      return "border-danger/40 bg-[#3a1d24] text-[#fecaca]";
    case "success":
      return "border-ok/40 bg-[#163024] text-[#bbf7d0]";
    default:
      return "border-line bg-[var(--menu-bg)] text-ink";
  }
};

const ToneIcon = ({ tone }: { tone: ToastTone }) => {
  const color =
    tone === "error"
      ? "var(--color-danger)"
      : tone === "success"
        ? "var(--color-ok)"
        : "var(--color-accent)";
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className="mt-0.5 shrink-0"
      aria-hidden
    >
      {tone === "error" ? (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="M8 4.2v5.2M8 11.3h.01"
            stroke="var(--auth-submit-ink)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      ) : tone === "success" ? (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="M4.8 8.1l2.1 2.1 4.3-4.4"
            fill="none"
            stroke="var(--auth-submit-ink)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="M8 4.5v.01M8 7v4.3"
            stroke="var(--auth-submit-ink)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
};
