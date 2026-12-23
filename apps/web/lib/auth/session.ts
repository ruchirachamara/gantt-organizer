export type AuthUser = {
  id: string;
  email?: string;
  username?: string;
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
  return user.email ?? user.username ?? "Signed in";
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

const AUTH_NO_REFRESH = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/exchange",
  "/auth/captcha/challenge",
  "/auth/captcha/solve",
  "/auth/forgot-password",
  "/auth/reset-password",
]);

let refreshInFlight: Promise<boolean> | null = null;

/** Attempt a single refresh; concurrent callers share the same promise. */
export const tryRefreshSession = (): Promise<boolean> => {
  if (!refreshInFlight) {
    refreshInFlight = fetch(
      `${apiBase()}/auth/refresh`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      }
    )
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
};

/**
 * Same-origin API calls that send httpOnly access + refresh cookies.
 * On 401, tries `/auth/refresh` once then retries the original request.
 */
export const apiFetch = async (
  path: string,
  init: RequestInit = {}
): Promise<Response> => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const doFetch = (): Promise<Response> =>
    fetch(`${apiBase()}${normalized}`, {
      ...init,
      credentials: "include",
      headers,
    });

  const res = await doFetch();
  if (res.status !== 401 || AUTH_NO_REFRESH.has(normalized)) {
    return res;
  }

  const refreshed = await tryRefreshSession();
  if (!refreshed) return res;
  return doFetch();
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

export type RegisterInput = {
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  captchaToken: string;
};

export type LoginInput = {
  identifier: string;
  password: string;
  captchaToken: string;
};

const readAuthError = async (res: Response): Promise<string> => {
  const body = (await res.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  if (Array.isArray(body?.message)) return body.message.join(", ");
  if (typeof body?.message === "string" && body.message.trim()) {
    return body.message;
  }
  return res.statusText || "Request failed";
};

export const postLogin = async (
  input: LoginInput
): Promise<{ user: AuthUser }> => {
  const res = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readAuthError(res));
  const body = (await res.json()) as { user?: AuthUser };
  if (!body.user?.id) throw new Error("Login did not return a user");
  return { user: body.user };
};

export const postRegister = async (
  input: RegisterInput
): Promise<{ user: AuthUser }> => {
  const res = await apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readAuthError(res));
  const body = (await res.json()) as { user?: AuthUser };
  if (!body.user?.id) throw new Error("Registration did not return a user");
  return { user: body.user };
};
