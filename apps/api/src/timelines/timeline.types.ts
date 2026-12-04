import type { EncryptedTimelinePayload } from "./timeline-crypto";

export type Task = {
  id: string;
  name: string;
  description?: string;
  start: string;
  end: string;
};

export type Project = {
  id: string;
  name: string;
  color: string;
  deadline: string;
  tasks: Task[];
};

export type TimelineData = {
  projects: Project[];
};

/** In-memory / API shape — always plaintext after decrypt. */
export type TimelineDocument = {
  id: string;
  userId: string;
  data: TimelineData;
  updatedAt: string;
};

/** Raw Cosmos document — `data` is encrypted at rest. */
export type TimelineDocumentStored = {
  id: string;
  userId: string;
  data: EncryptedTimelinePayload | TimelineData;
  updatedAt: string;
};
