"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthProvider";
import {
  applyTheme,
  DEFAULT_THEME,
  markThemeSession,
  readStoredTheme,
  storeTheme,
  type ThemeId,
} from "@/lib/theme";

type ThemeContextValue = {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const isAuthPath = (pathname: string | null): boolean =>
  Boolean(pathname?.startsWith("/auth"));

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const { user, ready } = useAuth();
  const pathname = usePathname();
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);

  useLayoutEffect(() => {
    if (!ready) return;

    if (!user || isAuthPath(pathname)) {
      markThemeSession(Boolean(user));
      applyTheme(DEFAULT_THEME);
      setThemeState(DEFAULT_THEME);
      return;
    }

    markThemeSession(true);
    const stored = readStoredTheme();
    applyTheme(stored);
    setThemeState(stored);
  }, [pathname, ready, user]);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    applyTheme(next);
    storeTheme(next);
    markThemeSession(true);
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
};
