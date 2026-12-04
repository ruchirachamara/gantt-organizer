import { Type } from "class-transformer";
import { IsArray, IsOptional, IsString, ValidateNested } from "class-validator";

export class TaskDto {
  @IsString()
  id!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  start!: string;

  @IsString()
  end!: string;
}

export class ProjectDto {
  @IsString()
  id!: string;

  @IsString()
  name!: string;

  @IsString()
  color!: string;

  @IsString()
  deadline!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskDto)
  tasks!: TaskDto[];
}

export class TimelineDataDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectDto)
  projects!: ProjectDto[];
}
