import { IsString, MaxLength, MinLength } from "class-validator";

export class ForgotPasswordDto {
  /** Email or username. */
  @IsString()
  @MinLength(1)
  @MaxLength(254)
  identifier!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4096)
  captchaToken!: string;
}
