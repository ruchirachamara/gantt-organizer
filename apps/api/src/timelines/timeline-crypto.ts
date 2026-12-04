import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import type { TimelineData } from "./timeline.types";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const VERSION = 1 as const;

/** Opaque blob stored in Cosmos — not human-readable project/task JSON. */
export type EncryptedTimelinePayload = {
  enc: true;
  v: typeof VERSION;
  iv: string;
  tag: string;
  ct: string;
};

@Injectable()
export class TimelineCrypto {
  constructor(private readonly config: ConfigService) {}

  isEncrypted(value: unknown): value is EncryptedTimelinePayload {
    if (!value || typeof value !== "object") return false;
    const v = value as Partial<EncryptedTimelinePayload>;
    return (
      v.enc === true &&
      v.v === VERSION &&
      typeof v.iv === "string" &&
      typeof v.tag === "string" &&
      typeof v.ct === "string"
    );
  }

  isPlainTimeline(value: unknown): value is TimelineData {
    if (!value || typeof value !== "object") return false;
    return Array.isArray((value as TimelineData).projects);
  }

  encrypt(data: TimelineData): EncryptedTimelinePayload {
    const key = this.encryptionKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGO, key, iv);
    const plaintext = Buffer.from(JSON.stringify(data), "utf8");
    const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      enc: true,
      v: VERSION,
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      ct: ct.toString("base64"),
    };
  }

  /**
   * Decrypt an encrypted Cosmos payload, or pass through legacy plaintext
   * documents so they keep working until the next save re-encrypts them.
   */
  decrypt(stored: EncryptedTimelinePayload | TimelineData): TimelineData {
    if (this.isPlainTimeline(stored) && !this.isEncrypted(stored)) {
      return stored;
    }
    if (!this.isEncrypted(stored)) {
      throw new UnauthorizedException("Timeline payload is corrupted");
    }

    try {
      const key = this.encryptionKey();
      const iv = Buffer.from(stored.iv, "base64");
      const tag = Buffer.from(stored.tag, "base64");
      const ct = Buffer.from(stored.ct, "base64");
      const decipher = createDecipheriv(ALGO, key, iv);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([
        decipher.update(ct),
        decipher.final(),
      ]).toString("utf8");
      const parsed = JSON.parse(plaintext) as unknown;
      if (!this.isPlainTimeline(parsed)) {
        throw new Error("Decrypted payload is not timeline data");
      }
      return parsed;
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new UnauthorizedException(
        "Could not decrypt timeline data — check DATA_ENCRYPTION_KEY"
      );
    }
  }

  private encryptionKey(): Buffer {
    const raw = this.config.get<string>("DATA_ENCRYPTION_KEY")?.trim();
    if (!raw) {
      throw new ServiceUnavailableException(
        "DATA_ENCRYPTION_KEY is not configured (32-byte key as base64 or hex)"
      );
    }

    let key: Buffer | null = null;
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      key = Buffer.from(raw, "hex");
    } else {
      try {
        key = Buffer.from(raw, "base64");
      } catch {
        key = null;
      }
    }

    if (!key || key.length !== KEY_BYTES) {
      throw new ServiceUnavailableException(
        "DATA_ENCRYPTION_KEY must decode to exactly 32 bytes (base64 or 64-char hex)"
      );
    }
    return key;
  }
}
