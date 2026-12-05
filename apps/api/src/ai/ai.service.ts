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

/**
 * Default to Azure OpenAI on Foundry (Claude TPM quota is often 0 until approved).
 * Override with AI_MODEL (e.g. claude-sonnet-4-6 once a Claude deployment exists).
 */
const DEFAULT_MODEL = "gpt-4o";
const AZURE_OPENAI_API_VERSION = "2024-10-21";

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

  private isAzureOpenAiModel(model: string): boolean {
    return /^(gpt-|o[0-9]|o4-)/i.test(model.trim());
  }

  private foundryApiKey(): string | undefined {
    return (
      this.config.get<string>("AZURE_OPENAI_API_KEY")?.trim() ||
      this.config.get<string>("ANTHROPIC_FOUNDRY_API_KEY")?.trim()
    );
  }

  private foundryResource(): string | undefined {
    return (
      this.config.get<string>("AZURE_OPENAI_RESOURCE")?.trim() ||
      this.config.get<string>("ANTHROPIC_FOUNDRY_RESOURCE")?.trim()
    );
  }

  private azureOpenAiEndpoint(): string {
    const explicit = this.config.get<string>("AZURE_OPENAI_ENDPOINT")?.trim();
    if (explicit) return explicit.replace(/\/$/, "");
    const resource = this.foundryResource();
    if (!resource) {
      throw new ServiceUnavailableException(
        "Azure OpenAI is not configured. Set AZURE_OPENAI_ENDPOINT or ANTHROPIC_FOUNDRY_RESOURCE."
      );
    }
    return `https://${resource}.openai.azure.com`;
  }

  /** Prefer Azure AI Foundry Claude; fall back to direct Anthropic API for local/dev. */
  private createClaudeClient(): ClaudeClient {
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

  private extractClaudeText(content: Anthropic.ContentBlock[]): string {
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
    if (err instanceof HttpException) {
      const status = err.getStatus();
      return status === 429 || status === 503;
    }
    const msg = err instanceof Error ? err.message : String(err);
    return (
      msg.includes("429") ||
      msg.includes("rate_limit") ||
      msg.includes("overloaded") ||
      msg.includes("529")
    );
  }

  private isMissingDeploymentError(err: unknown): boolean {
    if (err instanceof Anthropic.NotFoundError) return true;
    if (
      err instanceof Error &&
      (err.name === "NotFoundError" ||
        (err as Error & { status?: number }).status === 404)
    ) {
      return true;
    }
    const msg = err instanceof Error ? err.message : String(err);
    return (
      msg.includes("DeploymentNotFound") ||
      msg.includes("deployment not found") ||
      msg.includes("model_not_found") ||
      /\b404\b/.test(msg)
    );
  }

  private friendlyError(err: unknown, triedModels: string[]): string {
    if (err instanceof Anthropic.AuthenticationError) {
      return "Invalid AI credentials. Check Foundry / Azure OpenAI API key or ANTHROPIC_API_KEY on the API.";
    }
    if (err instanceof Anthropic.PermissionDeniedError) {
      return "AI credentials are missing permission for this model deployment.";
    }
    if (this.isMissingDeploymentError(err)) {
      return `AI model/deployment not available (tried: ${triedModels.join(", ")}).`;
    }
    if (this.isRetryableError(err)) {
      return (
        `AI API rate limit or temporary overload for ${triedModels.join(", ")}. ` +
        `Wait a moment and retry.`
      );
    }
    if (err instanceof Anthropic.APIError) {
      return err.message || "AI API request failed";
    }
    if (err instanceof HttpException) {
      const body = err.getResponse();
      if (typeof body === "string") return body;
      if (body && typeof body === "object" && "message" in body) {
        const message = (body as { message?: string | string[] }).message;
        if (Array.isArray(message)) return message.join("; ");
        if (typeof message === "string") return message;
      }
    }
    return err instanceof Error ? err.message : "AI request failed";
  }

  private async completeAzureOpenAi(
    modelName: string,
    system: string,
    userMessage: string
  ): Promise<string> {
    const apiKey = this.foundryApiKey();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        "Azure OpenAI is not configured. Set AZURE_OPENAI_API_KEY or ANTHROPIC_FOUNDRY_API_KEY."
      );
    }

    const endpoint = this.azureOpenAiEndpoint();
    const url =
      `${endpoint}/openai/deployments/${encodeURIComponent(modelName)}` +
      `/chat/completions?api-version=${AZURE_OPENAI_API_VERSION}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMessage },
        ],
        max_tokens: 8192,
        temperature: 0.2,
        response_format: { type: "json_object" },
      }),
    });

    const raw = await response.text();
    let payload: {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string; code?: string };
    } = {};
    try {
      payload = raw ? (JSON.parse(raw) as typeof payload) : {};
    } catch {
      payload = { error: { message: raw.slice(0, 300) } };
    }

    if (!response.ok) {
      const message =
        payload.error?.message ||
        `Azure OpenAI request failed (${response.status})`;
      if (response.status === 404) {
        const err = new Error(message) as Error & { status: number };
        err.name = "NotFoundError";
        err.status = 404;
        throw err;
      }
      if (response.status === 401) {
        throw new Anthropic.AuthenticationError(
          401,
          { message },
          message,
          new Headers()
        );
      }
      if (response.status === 403) {
        throw new Anthropic.PermissionDeniedError(
          403,
          { message },
          message,
          new Headers()
        );
      }
      if (response.status === 429 || response.status === 503) {
        throw new HttpException(message, response.status);
      }
      throw new Error(message);
    }

    const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      throw new Error("Azure OpenAI returned an empty response");
    }
    return text;
  }

  private async completeClaude(
    modelName: string,
    system: string,
    userMessage: string
  ): Promise<string> {
    const client = this.createClaudeClient();
    const message = await client.messages.create({
      model: modelName,
      max_tokens: 8192,
      system,
      messages: [{ role: "user", content: userMessage }],
      output_config: {
        effort: "low",
      },
    });
    return this.extractClaudeText(message.content);
  }

  async assist(
    prompt: string,
    data: TimelineData,
    today: string
  ): Promise<{ summary: string; data: TimelineData; model: string }> {
    const system = buildSystemPrompt();
    const models = this.resolveModels();
    const tried: string[] = [];
    let lastError: unknown;
    const userMessage = buildUserMessage(prompt.trim(), data, today);

    for (const modelName of models) {
      tried.push(modelName);
      try {
        const text = this.isAzureOpenAiModel(modelName)
          ? await this.completeAzureOpenAi(modelName, system, userMessage)
          : await this.completeClaude(modelName, system, userMessage);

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
        // Missing deployment / model: try the next configured model.
        if (this.isMissingDeploymentError(err) || this.isRetryableError(err)) {
          this.logger.warn(
            `AI model unavailable, trying next (${modelName}): ${
              err instanceof Error ? err.message : String(err)
            }`
          );
          continue;
        }
        this.logger.error(`AI API error (${modelName})`, err);
        throw new InternalServerErrorException(this.friendlyError(err, tried));
      }
    }

    this.logger.error("AI models exhausted", lastError);
    const status = this.isRetryableError(lastError)
      ? HttpStatus.TOO_MANY_REQUESTS
      : HttpStatus.INTERNAL_SERVER_ERROR;
    throw new HttpException(this.friendlyError(lastError, tried), status);
  }
}
