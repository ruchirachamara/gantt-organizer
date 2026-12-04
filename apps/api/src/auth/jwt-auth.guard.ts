import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthService } from "./auth.service";
import type { AuthUser } from "./auth.types";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string; cookie?: string };
      user?: AuthUser;
    }>();

    const token = this.auth.extractSessionToken(request);
    if (!token) {
      throw new UnauthorizedException("Missing session");
    }

    request.user = await this.auth.verifyAppToken(token);
    return true;
  }
}
