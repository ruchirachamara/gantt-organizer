import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes, randomUUID } from "crypto";
import type { CookieOptions } from "express";
import { OAuth2Client } from "google-auth-library";
import { SignJWT, jwtVerify } from "jose";
import type { AuthUser } from "./auth.types";
import { hashPassword, verifyPassword } from "./password";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";
import type { ForgotPasswordDto } from "./dto/forgot-password.dto";
import type { ResetPasswordDto } from "./dto/reset-password.dto";
import { MailService } from "./mail.service";
import { UsersRepository } from "../users/users.repository";
import type { UserDocument } from "../users/user.types";

/** Short-lived access JWT — presented on every API call. */
export const ACCESS_TTL = "15m";
export const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
/** Refresh token lifetime (absolute). */
export const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const SESSION_COOKIE_NAME = "gantt_session";
export const REFRESH_COOKIE_NAME = "gantt_refresh";

/** @deprecated Prefer ACCESS_TTL — kept for older call sites. */
export const SESSION_TTL = ACCESS_TTL;
/** @deprecated Prefer ACCESS_MAX_AGE_MS. */
export const SESSION_MAX_AGE_MS = ACCESS_MAX_AGE_MS;

const STATE_TTL_MS = 10 * 60 * 1000;
const EXCHANGE_TTL_MS = 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const RESET_GENERIC_MESSAGE =
  "If an account exists for that email or username, a reset link is on its way.";

type OAuthPurpose = "google_oauth" | "linkedin_oauth";

type TokenPair = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

type PendingExchange = TokenPair & {
  expiresAt: number;
};

type LinkedInUserInfo = {
  sub?: string;
  email?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
};

@Injectable()
export class AuthService {
  private readonly pendingExchanges = new Map<string, PendingExchange>();

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersRepository,
    private readonly mail: MailService
  ) {}

  isGoogleConfigured(): boolean {
    return Boolean(
      this.config.get<string>("GOOGLE_CLIENT_ID")?.trim() &&
        this.config.get<string>("GOOGLE_CLIENT_SECRET")?.trim()
    );
  }

  isLinkedInConfigured(): boolean {
    return Boolean(
      this.config.get<string>("LINKEDIN_CLIENT_ID")?.trim() &&
        this.config.get<string>("LINKEDIN_CLIENT_SECRET")?.trim()
    );
  }

  getGoogleRedirectUri(): string {
    const explicit = this.config.get<string>("GOOGLE_REDIRECT_URI")?.trim();
    if (explicit) return explicit;
    return `${this.getApiPublicUrl()}/auth/google/callback`;
  }

  getLinkedInRedirectUri(): string {
    const explicit = this.config.get<string>("LINKEDIN_REDIRECT_URI")?.trim();
    if (explicit) return explicit;
    // Default via the Next.js /api proxy (same origin users hit in the browser).
    return `${this.getFrontendOrigin()}/api/auth/linkedin/callback`;
  }

  getFrontendOrigin(): string {
    return (
      this.config.get<string>("FRONTEND_ORIGIN")?.trim() ||
      "http://localhost:3010"
    ).replace(/\/$/, "");
  }

  private getApiPublicUrl(): string {
    return (
      this.config.get<string>("API_PUBLIC_URL")?.trim() ||
      `http://localhost:${this.config.get<string>("PORT")?.trim() || "3001"}`
    ).replace(/\/$/, "");
  }

  private createOAuthClient(): OAuth2Client {
    const clientId = this.config.get<string>("GOOGLE_CLIENT_ID")?.trim();
    const clientSecret = this.config
      .get<string>("GOOGLE_CLIENT_SECRET")
      ?.trim();
    if (!clientId || !clientSecret) {
      throw new BadRequestException(
        "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set"
      );
    }
    return new OAuth2Client(clientId, clientSecret, this.getGoogleRedirectUri());
  }

  async createGoogleAuthUrl(): Promise<string> {
    const client = this.createOAuthClient();
    const state = await this.signState("google_oauth");
    return client.generateAuthUrl({
      access_type: "online",
      prompt: "select_account",
      scope: ["openid", "email", "profile"],
      state,
      include_granted_scopes: true,
    });
  }

  async handleGoogleCallback(
    code: string | undefined,
    state: string | undefined
  ): Promise<{ redirectUrl: string }> {
    if (!code) {
      throw new BadRequestException("Missing Google authorization code");
    }
    await this.verifyState(state, "google_oauth");

    const client = this.createOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      throw new UnauthorizedException("Google did not return an id_token");
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: this.config.get<string>("GOOGLE_CLIENT_ID")?.trim(),
    });
    const payload = ticket.getPayload();
    if (!payload?.sub) {
      throw new UnauthorizedException("Google token missing subject");
    }

    const user: AuthUser = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      givenName: payload.given_name,
      familyName: payload.family_name,
      picture: payload.picture,
    };
    await this.upsertOAuthUser(user, "google");
    return this.finishOAuthLogin(user);
  }

  async createLinkedInAuthUrl(): Promise<string> {
    const clientId = this.config.get<string>("LINKEDIN_CLIENT_ID")?.trim();
    if (!clientId) {
      throw new BadRequestException("LINKEDIN_CLIENT_ID must be set");
    }
    const state = await this.signState("linkedin_oauth");
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: this.getLinkedInRedirectUri(),
      state,
      scope: "openid profile email",
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  }

  async handleLinkedInCallback(
    code: string | undefined,
    state: string | undefined
  ): Promise<{ redirectUrl: string }> {
    if (!code) {
      throw new BadRequestException("Missing LinkedIn authorization code");
    }
    await this.verifyState(state, "linkedin_oauth");

    const clientId = this.config.get<string>("LINKEDIN_CLIENT_ID")?.trim();
    const clientSecret = this.config
      .get<string>("LINKEDIN_CLIENT_SECRET")
      ?.trim();
    if (!clientId || !clientSecret) {
      throw new BadRequestException(
        "LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET must be set"
      );
    }

    const tokenRes = await fetch(
      "https://www.linkedin.com/oauth/v2/accessToken",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: this.getLinkedInRedirectUri(),
          client_id: clientId,
          client_secret: clientSecret,
        }),
      }
    );
    const tokenBody = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    } | null;
    if (!tokenRes.ok || !tokenBody?.access_token) {
      const detail =
        tokenBody?.error_description ||
        tokenBody?.error ||
        `LinkedIn token exchange failed (${tokenRes.status})`;
      throw new UnauthorizedException(detail);
    }

    const profileRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenBody.access_token}` },
    });
    const profile = (await profileRes.json().catch(() => null)) as
      | LinkedInUserInfo
      | null;
    if (!profileRes.ok || !profile?.sub) {
      throw new UnauthorizedException("LinkedIn profile lookup failed");
    }

    const user: AuthUser = {
      // Prefix so Google / LinkedIn subjects never collide in our user ids.
      id: `linkedin:${profile.sub}`,
      email: profile.email,
      name: profile.name,
      givenName: profile.given_name,
      familyName: profile.family_name,
      picture: profile.picture,
    };
    await this.upsertOAuthUser(user, "linkedin");
    return this.finishOAuthLogin(user);
  }

  async register(dto: RegisterDto): Promise<TokenPair> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException("Passwords do not match");
    }

    const email = dto.email.trim();
    const emailLower = email.toLowerCase();
    const username = dto.username.trim();
    const usernameLower = username.toLowerCase();
    const firstName = dto.firstName.trim();
    const familyName = dto.lastName.trim();

    if (!firstName || !familyName) {
      throw new BadRequestException("First name and last name are required");
    }

    const [byEmail, byUsername] = await Promise.all([
      this.users.findByEmailLower(emailLower),
      this.users.findByUsernameLower(usernameLower),
    ]);
    if (byEmail) {
      throw new ConflictException("An account with this email already exists");
    }
    if (byUsername) {
      throw new ConflictException("This username is already taken");
    }

    const now = new Date().toISOString();
    const doc: UserDocument = {
      id: `local:${randomUUID()}`,
      email,
      emailLower,
      username,
      usernameLower,
      passwordHash: await hashPassword(dto.password),
      givenName: firstName,
      familyName,
      name: `${firstName} ${familyName}`,
      providers: ["local"],
      refreshTokens: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.users.create(doc);
    return this.issueTokenPair(this.toAuthUser(doc));
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const identifier = dto.identifier.trim();
    if (!identifier) {
      throw new UnauthorizedException("Invalid email/username or password");
    }

    const lower = identifier.toLowerCase();
    const user = identifier.includes("@")
      ? await this.users.findByEmailLower(lower)
      : (await this.users.findByUsernameLower(lower)) ||
        (await this.users.findByEmailLower(lower));

    if (!user?.passwordHash) {
      throw new UnauthorizedException("Invalid email/username or password");
    }

    const ok = await verifyPassword(dto.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException("Invalid email/username or password");
    }

    return this.issueTokenPair(this.toAuthUser(user));
  }

  async requestPasswordReset(
    dto: ForgotPasswordDto
  ): Promise<{ ok: true; message: string; resetUrl?: string }> {
    const identifier = dto.identifier.trim();
    const generic = { ok: true as const, message: RESET_GENERIC_MESSAGE };
    if (!identifier) return generic;

    const lower = identifier.toLowerCase();
    const user = identifier.includes("@")
      ? await this.users.findByEmailLower(lower)
      : (await this.users.findByUsernameLower(lower)) ||
        (await this.users.findByEmailLower(lower));

    if (!user?.passwordHash || !user.email) {
      return generic;
    }

    const rawToken = randomBytes(32).toString("base64url");
    const now = new Date();
    await this.users.setPasswordReset(user.id, {
      hash: this.hashRefreshToken(rawToken),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + RESET_TTL_MS).toISOString(),
    });

    const resetUrl = `${this.getFrontendOrigin()}/auth/reset?token=${encodeURIComponent(rawToken)}`;
    const mailed = await this.mail.sendPasswordReset(user.email, resetUrl);
    if (mailed) return generic;

    const allowDevLink =
      this.config.get<string>("PASSWORD_RESET_DEV_LINKS")?.trim() === "true" ||
      process.env.NODE_ENV !== "production";
    if (allowDevLink) {
      return { ...generic, resetUrl };
    }
    return generic;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException("Passwords do not match");
    }
    const hash = this.hashRefreshToken(dto.token.trim());
    const user = await this.users.findByPasswordResetHash(hash);
    if (!user?.passwordHash) {
      throw new BadRequestException("This reset link is invalid or has expired");
    }

    await this.users.replace({
      ...user,
      passwordHash: await hashPassword(dto.password),
      passwordReset: null,
      refreshTokens: [],
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  }

  /**
   * Rotate the refresh token and mint a new access token.
   * The presented refresh token is invalidated (one-time use).
   */
  async refresh(
    refreshToken: string | undefined
  ): Promise<TokenPair> {
    if (!refreshToken) {
      throw new UnauthorizedException("Missing refresh token");
    }
    const hash = this.hashRefreshToken(refreshToken);
    const found = await this.users.findByRefreshTokenHash(hash);
    if (!found) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const nextRaw = this.createRefreshTokenValue();
    const nextRecord = {
      hash: this.hashRefreshToken(nextRaw),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + REFRESH_MAX_AGE_MS).toISOString(),
    };
    const rotated = await this.users.rotateRefreshToken(
      found.user.id,
      hash,
      nextRecord
    );
    if (!rotated) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const user = this.toAuthUser(found.user);
    const accessToken = await this.signAccessToken(user);
    return { accessToken, refreshToken: nextRaw, user };
  }

  async revokeRefreshToken(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const hash = this.hashRefreshToken(refreshToken);
    const found = await this.users.findByRefreshTokenHash(hash);
    if (!found) return;
    await this.users.revokeRefreshToken(found.user.id, hash);
  }

  private async finishOAuthLogin(
    user: AuthUser
  ): Promise<{ redirectUrl: string }> {
    const pair = await this.issueTokenPair(user);
    const exchangeCode = this.createExchangeCode(pair);
    const redirectUrl = `${this.getFrontendOrigin()}/auth/callback?code=${encodeURIComponent(exchangeCode)}`;
    return { redirectUrl };
  }

  exchangeCode(code: string | undefined): TokenPair {
    if (!code) throw new BadRequestException("Missing exchange code");
    const pending = this.pendingExchanges.get(code);
    if (!pending || pending.expiresAt < Date.now()) {
      this.pendingExchanges.delete(code);
      throw new UnauthorizedException("Invalid or expired login code");
    }
    // Keep briefly so a React Strict Mode double-fetch can still succeed.
    pending.expiresAt = Math.min(pending.expiresAt, Date.now() + 5_000);
    return {
      accessToken: pending.accessToken,
      refreshToken: pending.refreshToken,
      user: pending.user,
    };
  }

  /** httpOnly access-token cookie — not readable by JS (XSS-resistant). */
  accessCookieOptions(): CookieOptions {
    const secure = this.getFrontendOrigin().startsWith("https://");
    return {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_MAX_AGE_MS,
    };
  }

  /** httpOnly refresh-token cookie — longer lived; rotated on use. */
  refreshCookieOptions(): CookieOptions {
    const secure = this.getFrontendOrigin().startsWith("https://");
    return {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_MAX_AGE_MS,
    };
  }

  /** @deprecated Use accessCookieOptions(). */
  sessionCookieOptions(): CookieOptions {
    return this.accessCookieOptions();
  }

  clearAccessCookieOptions(): CookieOptions {
    const { maxAge: _maxAge, ...opts } = this.accessCookieOptions();
    return opts;
  }

  clearRefreshCookieOptions(): CookieOptions {
    const { maxAge: _maxAge, ...opts } = this.refreshCookieOptions();
    return opts;
  }

  /** @deprecated Use clearAccessCookieOptions(). */
  clearSessionCookieOptions(): CookieOptions {
    return this.clearAccessCookieOptions();
  }

  /** Prefer Authorization Bearer, then the httpOnly access cookie. */
  extractSessionToken(request: {
    headers: { authorization?: string; cookie?: string };
  }): string | null {
    const header = request.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      const bearer = header.slice("Bearer ".length).trim();
      if (bearer) return bearer;
    }
    return this.readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
  }

  extractRefreshToken(request: {
    headers: { cookie?: string };
  }): string | null {
    return this.readCookie(request.headers.cookie, REFRESH_COOKIE_NAME);
  }

  private readCookie(
    cookieHeader: string | undefined,
    name: string
  ): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(";")) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      if (trimmed.slice(0, eq) !== name) continue;
      try {
        return decodeURIComponent(trimmed.slice(eq + 1));
      } catch {
        return trimmed.slice(eq + 1);
      }
    }
    return null;
  }

  async verifyAppToken(token: string): Promise<AuthUser> {
    const secret = this.jwtSecret();
    try {
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ["HS256"],
      });
      if (payload.typ === "refresh") {
        throw new UnauthorizedException("Refresh token cannot be used here");
      }
      const sub = typeof payload.sub === "string" ? payload.sub : null;
      if (!sub) throw new UnauthorizedException("Invalid token subject");
      return {
        id: sub,
        email: typeof payload.email === "string" ? payload.email : undefined,
        username:
          typeof payload.username === "string" ? payload.username : undefined,
        name: typeof payload.name === "string" ? payload.name : undefined,
        givenName:
          typeof payload.givenName === "string" ? payload.givenName : undefined,
        familyName:
          typeof payload.familyName === "string"
            ? payload.familyName
            : undefined,
        picture:
          typeof payload.picture === "string" ? payload.picture : undefined,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException("Invalid or expired token");
    }
  }

  private async issueTokenPair(user: AuthUser): Promise<TokenPair> {
    const existing = await this.users.getById(user.id);
    if (!existing) {
      throw new UnauthorizedException("User record missing for token issue");
    }
    const accessToken = await this.signAccessToken(user);
    const refreshToken = this.createRefreshTokenValue();
    await this.users.addRefreshToken(user.id, {
      hash: this.hashRefreshToken(refreshToken),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + REFRESH_MAX_AGE_MS).toISOString(),
    });
    return { accessToken, refreshToken, user };
  }

  private createExchangeCode(pair: TokenPair): string {
    this.pruneExchanges();
    const code = createHash("sha256")
      .update(randomBytes(32))
      .digest("hex");
    this.pendingExchanges.set(code, {
      ...pair,
      expiresAt: Date.now() + EXCHANGE_TTL_MS,
    });
    return code;
  }

  private pruneExchanges(): void {
    const now = Date.now();
    for (const [key, value] of this.pendingExchanges) {
      if (value.expiresAt < now) this.pendingExchanges.delete(key);
    }
  }

  private async signState(purpose: OAuthPurpose): Promise<string> {
    return new SignJWT({ purpose })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${STATE_TTL_MS / 1000}s`)
      .setJti(randomBytes(16).toString("hex"))
      .sign(this.jwtSecret());
  }

  private async verifyState(
    state: string | undefined,
    purpose: OAuthPurpose
  ): Promise<void> {
    if (!state) throw new BadRequestException("Missing OAuth state");
    try {
      const { payload } = await jwtVerify(state, this.jwtSecret(), {
        algorithms: ["HS256"],
      });
      if (payload.purpose !== purpose) {
        throw new UnauthorizedException("Invalid OAuth state");
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new UnauthorizedException("Invalid or expired OAuth state");
    }
  }

  private async signAccessToken(user: AuthUser): Promise<string> {
    return new SignJWT({
      typ: "access",
      email: user.email,
      username: user.username,
      name: user.name,
      givenName: user.givenName,
      familyName: user.familyName,
      picture: user.picture,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .sign(this.jwtSecret());
  }

  private createRefreshTokenValue(): string {
    return randomBytes(48).toString("base64url");
  }

  private hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private toAuthUser(doc: UserDocument): AuthUser {
    return {
      id: doc.id,
      email: doc.email,
      username: doc.username,
      name: doc.name,
      givenName: doc.givenName,
      familyName: doc.familyName,
      picture: doc.picture,
    };
  }

  private async upsertOAuthUser(
    user: AuthUser,
    provider: "google" | "linkedin"
  ): Promise<void> {
    const existing = await this.users.getById(user.id);
    const now = new Date().toISOString();
    if (existing) {
      const providers = existing.providers?.includes(provider)
        ? existing.providers
        : [...(existing.providers ?? []), provider];
      await this.users.replace({
        ...existing,
        email: user.email ?? existing.email,
        emailLower: user.email?.toLowerCase() ?? existing.emailLower,
        givenName: user.givenName ?? existing.givenName,
        familyName: user.familyName ?? existing.familyName,
        name: user.name ?? existing.name,
        picture: user.picture ?? existing.picture,
        providers,
        updatedAt: now,
      });
      return;
    }

    await this.users.create({
      id: user.id,
      email: user.email,
      emailLower: user.email?.toLowerCase(),
      givenName: user.givenName,
      familyName: user.familyName,
      name: user.name,
      picture: user.picture,
      providers: [provider],
      refreshTokens: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  private jwtSecret(): Uint8Array {
    const raw = this.config.get<string>("JWT_SECRET")?.trim();
    if (!raw || raw.length < 16) {
      throw new UnauthorizedException(
        "JWT_SECRET is not configured (min 16 characters)"
      );
    }
    return new TextEncoder().encode(raw);
  }
}
