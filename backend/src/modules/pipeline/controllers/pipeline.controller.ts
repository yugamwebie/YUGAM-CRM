import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { IsArray, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../../../common/auth/jwt-auth.guard';
import { Roles } from '../../../common/auth/roles.decorator';
import { RolesGuard } from '../../../common/auth/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

class StageOrderDto {
  @IsUUID()
  id!: string;

  orderIndex!: number;
}

class ReorderStagesDto {
  @IsUUID()
  pipelineId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StageOrderDto)
  stages!: StageOrderDto[];
}

@Controller('/api/v1/pipeline')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PipelineController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stages')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async getStages() {
    const stages = await this.prisma.pipelineStage.findMany({
      orderBy: [{ pipeline: { isDefault: 'desc' } }, { orderIndex: 'asc' }],
      include: {
        pipeline: {
          select: {
            id: true,
            name: true,
            orgId: true,
          },
        },
        _count: {
          select: { leads: true },
        },
      },
    });

    return { success: true, data: stages };
  }

  @Put('stages/reorder')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  async reorderStages(@Body() dto: ReorderStagesDto) {
    await this.prisma.$transaction(
      dto.stages.map((stage) =>
        this.prisma.pipelineStage.update({
          where: { id: stage.id },
          data: { orderIndex: stage.orderIndex },
        }),
      ),
    );

    return { success: true };
  }
}
