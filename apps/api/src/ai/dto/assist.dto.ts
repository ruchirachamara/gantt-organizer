import { Type } from "class-transformer";
import { IsString, MinLength, ValidateNested } from "class-validator";
import { TimelineDataDto } from "../../timelines/dto/timeline-data.dto";

export class AssistDto {
  @IsString()
  @MinLength(1)
  prompt!: string;

  @ValidateNested()
  @Type(() => TimelineDataDto)
  data!: TimelineDataDto;

  @IsString()
  @MinLength(1)
  today!: string;
}
