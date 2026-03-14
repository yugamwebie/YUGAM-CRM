import { LeadSource } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class LeadQueryDto {
  @IsOptional()
  @IsUUID()
  status?: string;

  @IsOptional()
  @IsEnum(LeadSource)
  source?: LeadSource;

  @IsOptional()
  @IsUUID()
  assignee?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @Transform(({ value }) => Number(value ?? 1))
  @Min(1)
  page = 1;

  @Transform(({ value }) => Number(value ?? 20))
  @Min(1)
  @Max(100)
  pageSize = 20;
}
