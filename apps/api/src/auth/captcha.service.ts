import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomInt, randomUUID } from "crypto";
import { SignJWT, jwtVerify } from "jose";

const CHALLENGE_TTL_SEC = 10 * 60;
const PROOF_TTL_SEC = 5 * 60;

type ChallengePayload = {
  typ: "captcha_challenge";
  a: number;
  b: number;
  op: "add" | "sub";
};

type ProofPayload = {
  typ: "captcha_proof";
  jti: string;
};

@Injectable()
export class CaptchaService {
  /** One-time proof tokens already consumed (prevents replay). */
  private readonly usedProofs = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  async createChallenge(): Promise<{
    challengeToken: string;
    prompt: string;
  }> {
    this.pruneUsedProofs();
    const a = randomInt(2, 12);
    const b = randomInt(1, 9);
    const op: ChallengePayload["op"] = randomInt(0, 2) === 0 ? "add" : "sub";
    const left = op === "sub" ? a + b : a;
    const right = b;
    const prompt =
      op === "add" ? `What is ${left} + ${right}?` : `What is ${left} − ${right}?`;

    const challengeToken = await new SignJWT({
      typ: "captcha_challenge",
      a: left,
      b: right,
      op,
    } satisfies ChallengePayload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${CHALLENGE_TTL_SEC}s`)
      .setJti(randomUUID())
      .sign(this.secret());

    return { challengeToken, prompt };
  }

  async solveChallenge(
    challengeToken: string | undefined,
    answer: string | undefined
  ): Promise<{ captchaToken: string }> {
    if (!challengeToken?.trim()) {
      throw new BadRequestException("Missing robot-check challenge");
    }
    if (answer === undefined || !String(answer).trim()) {
      throw new BadRequestException("Please answer the robot check");
    }

    let payload: ChallengePayload;
    try {
      const verified = await jwtVerify(challengeToken, this.secret(), {
        algorithms: ["HS256"],
      });
      payload = verified.payload as unknown as ChallengePayload;
    } catch {
      throw new UnauthorizedException("Robot check expired — try again");
    }

    if (payload.typ !== "captcha_challenge") {
      throw new UnauthorizedException("Invalid robot-check challenge");
    }

    const expected =
      payload.op === "add" ? payload.a + payload.b : payload.a - payload.b;
    const parsed = Number.parseInt(String(answer).trim(), 10);
    if (!Number.isFinite(parsed) || parsed !== expected) {
      throw new UnauthorizedException("Robot check answer is incorrect");
    }

    const jti = randomUUID();
    const captchaToken = await new SignJWT({
      typ: "captcha_proof",
      jti,
    } satisfies ProofPayload)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${PROOF_TTL_SEC}s`)
      .setJti(jti)
      .sign(this.secret());

    return { captchaToken };
  }

  /**
   * Verify a one-time proof token from the robot check.
   * Prefer this over Google siteverify so local + Azure work without external keys.
   */
  async verify(token: string, _remoteIp?: string): Promise<void> {
    if (!token?.trim()) {
      throw new UnauthorizedException("Please complete the robot check");
    }

    // Optional Google reCAPTCHA path when a secret is configured and the token
    // does not look like our JWT proof (three base64 segments).
    const googleSecret = this.config.get<string>("RECAPTCHA_SECRET_KEY")?.trim();
    if (googleSecret && token.split(".").length !== 3) {
      await this.verifyGoogle(token, googleSecret, _remoteIp);
      return;
    }

    this.pruneUsedProofs();
    let payload: ProofPayload;
    try {
      const verified = await jwtVerify(token, this.secret(), {
        algorithms: ["HS256"],
      });
      payload = verified.payload as unknown as ProofPayload;
    } catch {
      throw new UnauthorizedException("Robot check expired — try again");
    }

    if (payload.typ !== "captcha_proof" || !payload.jti) {
      throw new UnauthorizedException("Invalid robot check");
    }
    if (this.usedProofs.has(payload.jti)) {
      throw new UnauthorizedException("Robot check already used — try again");
    }
    this.usedProofs.set(payload.jti, Date.now() + PROOF_TTL_SEC * 1000);
  }

  private async verifyGoogle(
    token: string,
    secret: string,
    remoteIp?: string
  ): Promise<void> {
    const body = new URLSearchParams({
      secret,
      response: token,
    });
    if (remoteIp) body.set("remoteip", remoteIp);

    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const parsed = (await res.json().catch(() => null)) as {
      success?: boolean;
      "error-codes"?: string[];
    } | null;

    if (!res.ok || !parsed?.success) {
      const detail = parsed?.["error-codes"]?.join(", ");
      throw new UnauthorizedException(
        detail ? `Robot check failed (${detail})` : "Robot check failed"
      );
    }
  }

  private pruneUsedProofs(): void {
    const now = Date.now();
    for (const [jti, expiresAt] of this.usedProofs) {
      if (expiresAt < now) this.usedProofs.delete(jti);
    }
  }

  private secret(): Uint8Array {
    const raw =
      this.config.get<string>("CAPTCHA_SECRET")?.trim() ||
      this.config.get<string>("JWT_SECRET")?.trim();
    if (!raw || raw.length < 16) {
      throw new UnauthorizedException(
        "CAPTCHA_SECRET / JWT_SECRET is not configured"
      );
    }
    // Derive a dedicated key so captcha tokens cannot be confused with session JWTs.
    return createHash("sha256")
      .update(`gantt-captcha:${raw}`)
      .digest();
  }
}
