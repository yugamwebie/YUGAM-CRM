import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { addHours } from 'date-fns';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/auth/jwt-auth.guard';
import { Roles } from '../../../common/auth/roles.decorator';
import { RolesGuard } from '../../../common/auth/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateTaskDto } from '../dto/create-task.dto';

@Controller('/api/v1/tasks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TasksController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async createTask(@Body() dto: CreateTaskDto) {
    const task = await this.prisma.task.create({
      data: {
        leadId: dto.leadId,
        assignedTo: dto.assignedTo,
        title: dto.title,
        description: dto.description,
        dueDate: new Date(dto.dueDate),
        type: dto.type,
        status: dto.status,
      },
    });

    return { success: true, data: task };
  }

  @Get('upcoming')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.REP)
  async getUpcomingTasks() {
    const now = new Date();
    const in48Hours = addHours(now, 48);

    const tasks = await this.prisma.task.findMany({
      where: {
        dueDate: {
          gte: now,
          lte: in48Hours,
        },
        status: 'PENDING',
      },
      orderBy: { dueDate: 'asc' },
      include: {
        lead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return { success: true, data: tasks };
  }
}
