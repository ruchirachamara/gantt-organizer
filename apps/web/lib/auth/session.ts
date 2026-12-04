export type AuthUser = {
  id: string;
  email?: string;
  name?: string;
  givenName?: string;
  familyName?: string;
  picture?: string;
};

/** Prefer first + last, then first, then full name, then email. */
export const displayName = (user: AuthUser): string => {
  const first = user.givenName?.trim();
  const last = user.familyName?.trim();
  if (first && last) return `${first} ${last}`;
  if (first) return first;
  const full = user.name?.trim();
  if (full) return full;
  return user.email ?? "Signed in";
};

/** Legacy keys — cleared on load/logout so old JWTs are not left in localStorage. */
const LEGACY_TOKEN_KEY = "gantt-access-token";
const LEGACY_USER_KEY = "gantt-auth-user";

/** Drop any pre-cookie JWT that may still sit in localStorage. */
export const clearLegacySessionStorage = (): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    /* ignore */
  }
};

/**
 * Browser → Next rewrite prefix only. Always same-origin `/api/...`
 * so Nest receives `/auth/...` (never `localhost:3001/api/...`).
 */
export const apiBase = (): string => {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || "/api";
  // If someone set an absolute Nest URL, still force the proxy path.
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    return "/api";
  }
  return raw.replace(/\/$/, "") || "/api";
};

/** Same-origin API calls that send the httpOnly session cookie. */
export const apiFetch = (
  path: string,
  init: RequestInit = {}
): Promise<Response> => {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${apiBase()}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    credentials: "include",
    headers,
  });
};

/** Client ID present means the product expects Google SSO (Nest still needs secret). */
export const isGoogleConfigured = (): boolean =>
  Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim());

/** Client ID present means the product expects LinkedIn SSO (Nest still needs secret). */
export const isLinkedInConfigured = (): boolean =>
  Boolean(process.env.NEXT_PUBLIC_LINKEDIN_CLIENT_ID?.trim());

/** At least one SSO provider is advertised on the web app. */
export const isSsoConfigured = (): boolean =>
  isGoogleConfigured() || isLinkedInConfigured();

/** Nest-owned Google OAuth entry (via Next proxy). */
export const googleLoginUrl = (): string => `${apiBase()}/auth/google`;

/** Nest-owned LinkedIn OAuth entry (via Next proxy). */
export const linkedInLoginUrl = (): string => `${apiBase()}/auth/linkedin`;
