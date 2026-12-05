import Anthropic from "@anthropic-ai/sdk";
import { AnthropicFoundry } from "@anthropic-ai/foundry-sdk";
import {
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { TimelineData } from "../timelines/timeline.types";
import { buildSystemPrompt, buildUserMessage } from "./ai.prompt";
import { parseAiResponse } from "./ai.validate";

/** Default Foundry deployment name (override with AI_MODEL). */
const DEFAULT_MODEL = "claude-sonnet-4-6";

type ClaudeClient = Anthropic | AnthropicFoundry;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly config: ConfigService) {}

  private resolveModels(): string[] {
    const preferred =
      this.config.get<string>("AI_MODEL")?.trim() || DEFAULT_MODEL;
    const fallbacks = (
      this.config.get<string>("AI_FALLBACK_MODELS")?.split(",") ?? []
    )
      .map((m) => m.trim())
      .filter(Boolean)
      .filter((m) => m !== preferred);
    return [...new Set([preferred, ...fallbacks])];
  }

  /** Prefer Azure AI Foundry; fall back to direct Anthropic API for local/dev. */
  private createClient(): ClaudeClient {
    const foundryKey = this.config
      .get<string>("ANTHROPIC_FOUNDRY_API_KEY")
      ?.trim();
    const foundryResource = this.config
      .get<string>("ANTHROPIC_FOUNDRY_RESOURCE")
      ?.trim();
    const foundryBaseUrl = this.config
      .get<string>("ANTHROPIC_FOUNDRY_BASE_URL")
      ?.trim();

    if (foundryKey && (foundryResource || foundryBaseUrl)) {
      return new AnthropicFoundry({
        apiKey: foundryKey,
        ...(foundryResource ? { resource: foundryResource } : {}),
        ...(foundryBaseUrl ? { baseURL: foundryBaseUrl } : {}),
      });
    }

    const apiKey = this.config.get<string>("ANTHROPIC_API_KEY")?.trim();
    if (apiKey) {
      return new Anthropic({ apiKey });
    }

    throw new ServiceUnavailableException(
      "Claude is not configured. Set ANTHROPIC_FOUNDRY_API_KEY + ANTHROPIC_FOUNDRY_RESOURCE (Azure AI Foundry), or ANTHROPIC_API_KEY for direct Anthropic API."
    );
  }

  private extractText(content: Anthropic.ContentBlock[]): string {
    return content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
  }

  private isRetryableError(err: unknown): boolean {
    if (err instanceof Anthropic.RateLimitError) return true;
    if (err instanceof Anthropic.APIError) {
      return err.status === 429 || err.status === 503 || err.status === 529;
    }
    const msg = err instanceof Error ? err.message : String(err);
    return (
      msg.includes("429") ||
      msg.includes("rate_limit") ||
      msg.includes("overloaded") ||
      msg.includes("529")
    );
  }

  private friendlyError(err: unknown, triedModels: string[]): string {
    if (err instanceof Anthropic.AuthenticationError) {
      return "Invalid Claude credentials. Check ANTHROPIC_FOUNDRY_API_KEY (Foundry) or ANTHROPIC_API_KEY on the API.";
    }
    if (err instanceof Anthropic.PermissionDeniedError) {
      return "Claude credentials are missing permission for this model deployment.";
    }
    if (err instanceof Anthropic.NotFoundError) {
      return `Claude model/deployment not available (tried: ${triedModels.join(", ")}).`;
    }
    if (this.isRetryableError(err)) {
      return (
        `Claude API rate limit or temporary overload for ${triedModels.join(", ")}. ` +
        `Wait a moment and retry.`
      );
    }
    if (err instanceof Anthropic.APIError) {
      return err.message || "Claude API request failed";
    }
    return err instanceof Error ? err.message : "AI request failed";
  }

  async assist(
    prompt: string,
    data: TimelineData,
    today: string
  ): Promise<{ summary: string; data: TimelineData; model: string }> {
    const client = this.createClient();
    const system = buildSystemPrompt();
    const models = this.resolveModels();
    const tried: string[] = [];
    let lastError: unknown;
    const userMessage = buildUserMessage(prompt.trim(), data, today);

    for (const modelName of models) {
      tried.push(modelName);
      try {
        const message = await client.messages.create({
          model: modelName,
          max_tokens: 8192,
          system,
          messages: [{ role: "user", content: userMessage }],
          output_config: {
            effort: "low",
          },
        });

        const text = this.extractText(message.content);
        const parsed = parseAiResponse(text, data);
        if (!parsed.ok) {
          throw new UnprocessableEntityException(parsed.error);
        }

        return {
          summary: parsed.summary,
          data: parsed.data,
          model: modelName,
        };
      } catch (err) {
        if (
          err instanceof UnprocessableEntityException ||
          err instanceof ServiceUnavailableException
        ) {
          throw err;
        }
        lastError = err;
        if (this.isRetryableError(err)) continue;
        this.logger.error(`AI API error (${modelName})`, err);
        throw new InternalServerErrorException(
          this.friendlyError(err, tried)
        );
      }
    }

    this.logger.error("AI Model API quota exhausted", lastError);
    throw new HttpException(
      this.friendlyError(lastError, tried),
      HttpStatus.TOO_MANY_REQUESTS
    );
  }
}
