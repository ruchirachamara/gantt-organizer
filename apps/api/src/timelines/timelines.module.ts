import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { TimelineCrypto } from "./timeline-crypto";
import { TimelinesController } from "./timelines.controller";
import { TimelinesRepository } from "./timelines.repository";
import { TimelinesService } from "./timelines.service";

@Module({
  imports: [AuthModule],
  controllers: [TimelinesController],
  providers: [TimelineCrypto, TimelinesRepository, TimelinesService],
})
export class TimelinesModule {}
