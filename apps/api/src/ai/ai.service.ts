import Anthropic from "@anthropic-ai/sdk";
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

const DEFAULT_MODEL = "claude-opus-5-5";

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
      return "Invalid Anthropic API key. Check ANTHROPIC_API_KEY on the API.";
    }
    if (err instanceof Anthropic.PermissionDeniedError) {
      return "Anthropic API key is missing permission for this model.";
    }
    if (err instanceof Anthropic.NotFoundError) {
      return `API model not available (tried: ${triedModels.join(", ")}).`;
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
    const apiKey = this.config.get<string>("ANTHROPIC_API_KEY")?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "ANTHROPIC_API_KEY is not set in the API environment."
      );
    }

    const client = new Anthropic({ apiKey });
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
