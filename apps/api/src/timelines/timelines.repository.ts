import { Inject, Injectable } from "@nestjs/common";
import type { Container } from "@azure/cosmos";
import { COSMOS_CONTAINER } from "../cosmos/cosmos.constants";
import { TimelineCrypto } from "./timeline-crypto";
import type {
  TimelineData,
  TimelineDocument,
  TimelineDocumentStored,
} from "./timeline.types";

@Injectable()
export class TimelinesRepository {
  constructor(
    @Inject(COSMOS_CONTAINER) private readonly container: Container,
    private readonly crypto: TimelineCrypto
  ) {}

  async getByUserId(userId: string): Promise<TimelineDocument | null> {
    try {
      const { resource } = await this.container
        .item(userId, userId)
        .read<TimelineDocumentStored>();
      if (!resource) return null;
      return this.toPlainDocument(resource);
    } catch (err) {
      if ((err as { code?: number }).code === 404) return null;
      throw err;
    }
  }

  async upsert(
    userId: string,
    data: TimelineData
  ): Promise<TimelineDocument> {
    const stored: TimelineDocumentStored = {
      id: userId,
      userId,
      data: this.crypto.encrypt(data),
      updatedAt: new Date().toISOString(),
    };
    const { resource } = await this.container.items.upsert<TimelineDocumentStored>(
      stored
    );
    if (!resource) {
      throw new Error("Cosmos upsert returned no resource");
    }
    return this.toPlainDocument(resource);
  }

  async deleteByUserId(userId: string): Promise<boolean> {
    try {
      await this.container.item(userId, userId).delete();
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === 404) return false;
      throw err;
    }
  }

  private toPlainDocument(resource: TimelineDocumentStored): TimelineDocument {
    return {
      id: resource.id,
      userId: resource.userId,
      data: this.crypto.decrypt(resource.data),
      updatedAt: resource.updatedAt,
    };
  }
}
