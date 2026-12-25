export const PROVIDER_NAME: string;

export function otelAttributes(ev: {
  key: string;
  variation?: number | null;
  reason?: { kind: string; error?: string };
  contextKey?: string;
}): Record<string, string>;

export class FlagsClient {
  ready: boolean;
  context: Record<string, unknown>;
  constructor(options: {
    baseUrl: string;
    sdkKey: string;
    context?: Record<string, unknown>;
    streaming?: boolean;
    pollInterval?: number;
  });
  init(): Promise<this>;
  refresh(): Promise<Record<string, unknown>>;
  identify(context: Record<string, unknown>): Promise<Record<string, unknown>>;
  variation<T>(key: string, defaultValue: T): T;
  isEnabled(key: string, defaultValue?: boolean): boolean;
  all(): Record<string, unknown>;
  on(event: string, fn: (...args: unknown[]) => void): () => void;
  close(): void;
}
