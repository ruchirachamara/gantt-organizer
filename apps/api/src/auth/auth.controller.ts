import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
  AuthService,
  REFRESH_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "./auth.service";
import { CaptchaService } from "./captcha.service";
import { CurrentUser } from "./auth.decorators";
import type { AuthUser } from "./auth.types";
import { ExchangeCodeDto } from "./dto/exchange-code.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { SolveCaptchaDto } from "./dto/solve-captcha.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly captcha: CaptchaService
  ) {}

  /** Issue a short-lived robot-check challenge for login/register. */
  @Get("captcha/challenge")
  createCaptchaChallenge() {
    return this.captcha.createChallenge();
  }

  /** Solve the challenge and receive a one-time captcha proof token. */
  @Post("captcha/solve")
  solveCaptcha(@Body() body: SolveCaptchaDto) {
    return this.captcha.solveChallenge(body.challengeToken, body.answer);
  }

  /** Email/password registration — issues access + refresh cookies. */
  @Post("register")
  async register(
    @Body() body: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.captcha.verify(body.captchaToken, req.ip);
    const pair = await this.auth.register(body);
    this.setAuthCookies(res, pair.accessToken, pair.refreshToken);
    return { user: pair.user };
  }

  /** Email/username + password login — issues access + refresh cookies. */
  @Post("login")
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.captcha.verify(body.captchaToken, req.ip);
    const pair = await this.auth.login(body);
    this.setAuthCookies(res, pair.accessToken, pair.refreshToken);
    return { user: pair.user };
  }

  /** Start a password reset for a local account. Always returns a generic message. */
  @Post("forgot-password")
  async forgotPassword(
    @Body() body: ForgotPasswordDto,
    @Req() req: Request
  ) {
    await this.captcha.verify(body.captchaToken, req.ip);
    return this.auth.requestPasswordReset(body);
  }

  /** Complete a password reset with a one-time token. */
  @Post("reset-password")
  async resetPassword(
    @Body() body: ResetPasswordDto,
    @Req() req: Request
  ) {
    await this.captcha.verify(body.captchaToken, req.ip);
    return this.auth.resetPassword(body);
  }

  /**
   * Rotate refresh token and mint a new short-lived access token.
   * Refresh cookie is one-time use (rotated on every call).
   */
  @Post("refresh")
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const presented = this.auth.extractRefreshToken(req);
    const pair = await this.auth.refresh(presented ?? undefined);
    this.setAuthCookies(res, pair.accessToken, pair.refreshToken);
    return { user: pair.user };
  }

  /** Start Google OAuth — browser redirect handled by Nest. */
  @Get("google")
  async googleStart(@Res() res: Response) {
    if (!this.auth.isGoogleConfigured()) {
      return res
        .status(503)
        .send(
          "Google SSO is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the API."
        );
    }
    const url = await this.auth.createGoogleAuthUrl();
    return res.redirect(url);
  }

  /** Google redirects here with ?code&state — Nest exchanges and sends user back to the web app. */
  @Get("google/callback")
  async googleCallback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") oauthError: string | undefined,
    @Res() res: Response
  ) {
    return this.finishOAuthCallback(res, oauthError, () =>
      this.auth.handleGoogleCallback(code, state)
    );
  }

  /** Start LinkedIn OAuth — browser redirect handled by Nest. */
  @Get("linkedin")
  async linkedInStart(@Res() res: Response) {
    if (!this.auth.isLinkedInConfigured()) {
      return res
        .status(503)
        .send(
          "LinkedIn SSO is not configured. Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET on the API."
        );
    }
    const url = await this.auth.createLinkedInAuthUrl();
    return res.redirect(url);
  }

  /** LinkedIn redirects here with ?code&state — Nest exchanges and sends user back to the web app. */
  @Get("linkedin/callback")
  async linkedInCallback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") oauthError: string | undefined,
    @Query("error_description") errorDescription: string | undefined,
    @Res() res: Response
  ) {
    const detail = errorDescription || oauthError;
    return this.finishOAuthCallback(res, detail, () =>
      this.auth.handleLinkedInCallback(code, state)
    );
  }

  /**
   * One-time code → httpOnly access + refresh cookies.
   * JWTs never go into localStorage / JS-readable storage.
   */
  @Post("exchange")
  exchange(
    @Body() body: ExchangeCodeDto,
    @Res({ passthrough: true }) res: Response
  ) {
    const { accessToken, refreshToken, user } = this.auth.exchangeCode(
      body.code
    );
    this.setAuthCookies(res, accessToken, refreshToken);
    return { user };
  }

  /** Clear cookies and revoke the presented refresh token. */
  @Post("logout")
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const refresh = this.auth.extractRefreshToken(req);
    await this.auth.revokeRefreshToken(refresh ?? undefined);
    res.clearCookie(
      SESSION_COOKIE_NAME,
      this.auth.clearAccessCookieOptions()
    );
    res.clearCookie(
      REFRESH_COOKIE_NAME,
      this.auth.clearRefreshCookieOptions()
    );
    return { ok: true };
  }

  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string
  ): void {
    res.cookie(
      SESSION_COOKIE_NAME,
      accessToken,
      this.auth.accessCookieOptions()
    );
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      this.auth.refreshCookieOptions()
    );
  }

  private async finishOAuthCallback(
    res: Response,
    oauthError: string | undefined,
    handle: () => Promise<{ redirectUrl: string }>
  ) {
    const frontend = this.auth.getFrontendOrigin();
    if (oauthError) {
      return res.redirect(
        `${frontend}/auth/callback?error=${encodeURIComponent(oauthError)}`
      );
    }
    try {
      const { redirectUrl } = await handle();
      return res.redirect(redirectUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign-in failed";
      return res.redirect(
        `${frontend}/auth/callback?error=${encodeURIComponent(message)}`
      );
    }
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
