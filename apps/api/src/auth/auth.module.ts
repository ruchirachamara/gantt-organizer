import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CaptchaService } from "./captcha.service";
import { GuestIdGuard } from "./guest-id.guard";
import { JwtAuthGuard } from "./jwt-auth.guard";

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, CaptchaService, JwtAuthGuard, GuestIdGuard],
  exports: [AuthService, CaptchaService, JwtAuthGuard, GuestIdGuard],
})
export class AuthModule {}
