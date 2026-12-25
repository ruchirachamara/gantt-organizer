"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { FlagsClient } from "@/lib/flags-client.js";

export const FLAG_AI_ASSISTANT = "ai-assistant";
export const FLAG_THEME_PICKER = "theme-picker";
export const FLAG_WELCOME_BANNER = "welcome-banner";

type FlagsContextValue = {
  ready: boolean;
  aiAssistant: boolean;
  themePicker: boolean;
  welcomeBanner: string;
};

const FlagsContext = createContext<FlagsContextValue | null>(null);

const flagsBaseUrl = (): string =>
  (process.env.NEXT_PUBLIC_FLAGS_URL?.trim() || "http://localhost:4000").replace(/\/$/, "");

const flagsSdkKey = (): string => process.env.NEXT_PUBLIC_FLAGS_SDK_KEY?.trim() || "";

const readFlags = (client: FlagsClient | null): Omit<FlagsContextValue, "ready"> => ({
  aiAssistant: client ? client.isEnabled(FLAG_AI_ASSISTANT, true) : true,
  themePicker: client ? client.isEnabled(FLAG_THEME_PICKER, true) : true,
  welcomeBanner: client ? String(client.variation(FLAG_WELCOME_BANNER, "") || "") : "",
});

export const FlagsProvider = ({ children }: { children: ReactNode }) => {
  const { user, ready: authReady } = useAuth();
  const [ready, setReady] = useState(!flagsSdkKey());
  const [values, setValues] = useState(() => readFlags(null));

  useEffect(() => {
    const sdkKey = flagsSdkKey();
    if (!sdkKey) {
      setValues(readFlags(null));
      setReady(true);
      return;
    }
    if (!authReady) return;

    const context = user?.id
      ? {
          key: user.id,
          email: user.email,
          username: user.username,
          name: user.name,
        }
      : { key: "anonymous" };
    const client = new FlagsClient({
      baseUrl: flagsBaseUrl(),
      sdkKey,
      context,
    });
    const sync = () => setValues(readFlags(client));
    client.on("ready", sync);
    client.on("change", sync);
    let cancelled = false;
    void client.init().then(() => {
      if (cancelled) return;
      sync();
      setReady(true);
    });
    return () => {
      cancelled = true;
      client.close();
    };
  }, [authReady, user?.id, user?.email, user?.username, user?.name]);

  const value = useMemo(
    () => ({ ready, ...values }),
    [ready, values]
  );
  return <FlagsContext.Provider value={value}>{children}</FlagsContext.Provider>;
};

export const useFlags = (): FlagsContextValue => {
  const ctx = useContext(FlagsContext);
  if (!ctx) throw new Error("useFlags must be used within FlagsProvider");
  return ctx;
};
