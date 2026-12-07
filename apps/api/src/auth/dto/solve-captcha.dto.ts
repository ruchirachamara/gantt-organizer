import { IsString, MaxLength, MinLength } from "class-validator";

export class SolveCaptchaDto {
  @IsString()
  @MinLength(10)
  @MaxLength(4096)
  challengeToken!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(16)
  answer!: string;
}
