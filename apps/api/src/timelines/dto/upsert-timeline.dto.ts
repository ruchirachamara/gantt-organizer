import { Type } from "class-transformer";
import { ValidateNested } from "class-validator";
import { TimelineDataDto } from "./timeline-data.dto";

export class UpsertTimelineDto {
  @ValidateNested()
  @Type(() => TimelineDataDto)
  data!: TimelineDataDto;
}
