import { Inject, Injectable } from "@nestjs/common";
import type { Container } from "@azure/cosmos";
import { COSMOS_USERS_CONTAINER } from "../cosmos/cosmos.constants";
import type {
  PasswordResetRecord,
  RefreshTokenRecord,
  UserDocument,
} from "./user.types";

@Injectable()
export class UsersRepository {
  constructor(
    @Inject(COSMOS_USERS_CONTAINER) private readonly container: Container
  ) {}

  async getById(id: string): Promise<UserDocument | null> {
    try {
      const { resource } = await this.container.item(id, id).read<UserDocument>();
      return resource ?? null;
    } catch (err) {
      if ((err as { code?: number }).code === 404) return null;
      throw err;
    }
  }

  async findByEmailLower(emailLower: string): Promise<UserDocument | null> {
    const { resources } = await this.container.items
      .query<UserDocument>({
        query:
          "SELECT * FROM c WHERE c.emailLower = @emailLower OFFSET 0 LIMIT 1",
        parameters: [{ name: "@emailLower", value: emailLower }],
      })
      .fetchAll();
    return resources[0] ?? null;
  }

  async findByUsernameLower(usernameLower: string): Promise<UserDocument | null> {
    const { resources } = await this.container.items
      .query<UserDocument>({
        query:
          "SELECT * FROM c WHERE c.usernameLower = @usernameLower OFFSET 0 LIMIT 1",
        parameters: [{ name: "@usernameLower", value: usernameLower }],
      })
      .fetchAll();
    return resources[0] ?? null;
  }

  async create(doc: UserDocument): Promise<UserDocument> {
    const { resource } = await this.container.items.create<UserDocument>(doc);
    if (!resource) throw new Error("Cosmos user create returned no resource");
    return resource as UserDocument;
  }

  async upsert(doc: UserDocument): Promise<UserDocument> {
    const { resource } =
      await this.container.items.upsert<UserDocument>(doc);
    if (!resource) throw new Error("Cosmos user upsert returned no resource");
    return resource as UserDocument;
  }

  async replace(doc: UserDocument): Promise<UserDocument> {
    const { resource } = await this.container
      .item(doc.id, doc.id)
      .replace<UserDocument>(doc);
    if (!resource) throw new Error("Cosmos user replace returned no resource");
    return resource as UserDocument;
  }

  async addRefreshToken(
    userId: string,
    record: RefreshTokenRecord
  ): Promise<void> {
    const user = await this.getById(userId);
    if (!user) return;
    const now = Date.now();
    const kept = (user.refreshTokens ?? []).filter(
      (t) => new Date(t.expiresAt).getTime() > now
    );
    // Cap stored refresh tokens per user to limit document growth.
    const next = [...kept, record].slice(-20);
    await this.replace({
      ...user,
      refreshTokens: next,
      updatedAt: new Date().toISOString(),
    });
  }

  async rotateRefreshToken(
    userId: string,
    oldHash: string,
    next: RefreshTokenRecord
  ): Promise<boolean> {
    const user = await this.getById(userId);
    if (!user) return false;
    const now = Date.now();
    const existing = (user.refreshTokens ?? []).find((t) => t.hash === oldHash);
    if (!existing || new Date(existing.expiresAt).getTime() <= now) {
      return false;
    }
    const kept = (user.refreshTokens ?? []).filter(
      (t) => t.hash !== oldHash && new Date(t.expiresAt).getTime() > now
    );
    await this.replace({
      ...user,
      refreshTokens: [...kept, next].slice(-20),
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  async revokeRefreshToken(userId: string, hash: string): Promise<void> {
    const user = await this.getById(userId);
    if (!user) return;
    const next = (user.refreshTokens ?? []).filter((t) => t.hash !== hash);
    if (next.length === (user.refreshTokens ?? []).length) return;
    await this.replace({
      ...user,
      refreshTokens: next,
      updatedAt: new Date().toISOString(),
    });
  }

  async findByPasswordResetHash(
    hash: string
  ): Promise<UserDocument | null> {
    const { resources } = await this.container.items
      .query<UserDocument>({
        query:
          "SELECT * FROM c WHERE c.passwordReset.hash = @hash OFFSET 0 LIMIT 1",
        parameters: [{ name: "@hash", value: hash }],
      })
      .fetchAll();
    const user = resources[0];
    if (!user?.passwordReset) return null;
    if (new Date(user.passwordReset.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    return user;
  }

  async setPasswordReset(
    userId: string,
    record: PasswordResetRecord
  ): Promise<void> {
    const user = await this.getById(userId);
    if (!user) return;
    await this.replace({
      ...user,
      passwordReset: record,
      updatedAt: new Date().toISOString(),
    });
  }

  async findByRefreshTokenHash(
    hash: string
  ): Promise<{ user: UserDocument; record: RefreshTokenRecord } | null> {
    const { resources } = await this.container.items
      .query<UserDocument>({
        query:
          "SELECT * FROM c WHERE ARRAY_CONTAINS(c.refreshTokens, { hash: @hash }, true) OFFSET 0 LIMIT 1",
        parameters: [{ name: "@hash", value: hash }],
      })
      .fetchAll();
    const user = resources[0];
    if (!user) return null;
    const record = (user.refreshTokens ?? []).find((t) => t.hash === hash);
    if (!record) return null;
    if (new Date(record.expiresAt).getTime() <= Date.now()) return null;
    return { user, record };
  }
}
