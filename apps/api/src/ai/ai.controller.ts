import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AiService } from "./ai.service";
import { AssistDto } from "./dto/assist.dto";

@Controller("ai")
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  async assist(@Body() body: AssistDto) {
    return this.ai.assist(body.prompt, body.data, body.today);
  }
}
