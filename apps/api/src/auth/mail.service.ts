import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer from "nodemailer";

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.config.get<string>("SMTP_HOST")?.trim() &&
        this.config.get<string>("SMTP_FROM")?.trim()
    );
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<boolean> {
    if (!this.isConfigured()) return false;

    const host = this.config.get<string>("SMTP_HOST")!.trim();
    const port = Number(this.config.get<string>("SMTP_PORT")?.trim() || "587");
    const user = this.config.get<string>("SMTP_USER")?.trim();
    const pass = this.config.get<string>("SMTP_PASS")?.trim();
    const from = this.config.get<string>("SMTP_FROM")!.trim();
    const secure =
      this.config.get<string>("SMTP_SECURE")?.trim() === "true" || port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
    });

    try {
      await transporter.sendMail({
        from,
        to,
        subject: "Reset your Gantt Timelines password",
        text: [
          "You asked to reset your Gantt Timelines password.",
          "",
          `Open this link to choose a new password: ${resetUrl}`,
          "",
          "This link expires in 30 minutes. If you did not request a reset, you can ignore this email.",
        ].join("\n"),
        html: `<p>You asked to reset your Gantt Timelines password.</p><p><a href="${resetUrl}">Choose a new password</a></p><p>This link expires in 30 minutes. If you did not request a reset, you can ignore this email.</p>`,
      });
      return true;
    } catch (err) {
      this.logger.error(
        `Password reset email failed: ${err instanceof Error ? err.message : "unknown error"}`
      );
      return false;
    }
  }
}
