import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/auth/jwt-auth.guard';
import { Roles } from '../../../common/auth/roles.decorator';
import { RolesGuard } from '../../../common/auth/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateLeadDto } from '../dto/create-lead.dto';
import { LeadQueryDto } from '../dto/lead-query.dto';
import { UpdateLeadStageDto } from '../dto/update-lead-stage.dto';
import { LeadAssignmentEngine } from '../services/lead-assignment.engine';

@Controller('/api/v1/leads')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LeadsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leadAssignmentEngine: LeadAssignmentEngine,
  ) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async listLeads(@Query() query: LeadQueryDto) {
    const where = {
      statusId: query.status,
      source: query.source,
      assignedTo: query.assignee,
      createdAt:
        query.dateFrom || query.dateTo
          ? {
              gte: query.dateFrom ? new Date(query.dateFrom) : undefined,
              lte: query.dateTo ? new Date(query.dateTo) : undefined,
            }
          : undefined,
      OR: query.search
        ? [
            { firstName: { contains: query.search, mode: 'insensitive' as const } },
            { lastName: { contains: query.search, mode: 'insensitive' as const } },
            { email: { contains: query.search, mode: 'insensitive' as const } },
            { phone: { contains: query.search } },
          ]
        : undefined,
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          assignee: { select: { id: true, name: true, email: true } },
          stage: true,
        },
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      success: true,
      data: items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
    };
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async createLead(@Body() dto: CreateLeadDto) {
    const lead = await this.prisma.lead.create({
      data: {
        orgId: dto.orgId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email?.toLowerCase(),
        phone: dto.phone,
        source: dto.source,
        campaignName: dto.campaignName,
        statusId: dto.statusId,
        value: dto.value,
        location: dto.location,
      },
    });

    await this.leadAssignmentEngine.assignLead(lead.id);

    return {
      success: true,
      data: lead,
    };
  }

  @Patch(':id/stage')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async updateStage(@Param('id') id: string, @Body() dto: UpdateLeadStageDto) {
    const updated = await this.prisma.lead.update({
      where: { id },
      data: {
        statusId: dto.stageId,
      },
      include: {
        stage: true,
      },
    });

    await this.prisma.activityLog.create({
      data: {
        leadId: id,
        actionType: 'STAGE_CHANGE',
        content: {
          stageId: dto.stageId,
        },
      },
    });

    return {
      success: true,
      data: updated,
    };
  }
}
