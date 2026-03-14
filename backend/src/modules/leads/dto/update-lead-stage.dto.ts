import { IsUUID } from 'class-validator';

export class UpdateLeadStageDto {
  @IsUUID()
  stageId!: string;
}
