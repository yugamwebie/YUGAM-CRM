import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtStrategy } from '../common/auth/jwt.strategy';
import { RolesGuard } from '../common/auth/roles.guard';
import { WebhookRateLimitGuard } from '../common/guards/webhook-rate-limit.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from './analytics/services/analytics.service';
import { LeadsController } from './leads/controllers/leads.controller';
import { WebhooksController } from './leads/controllers/webhooks.controller';
import { LeadAssignmentEngine } from './leads/services/lead-assignment.engine';
import { LEAD_INGESTION_QUEUE, LeadIngestionService } from './leads/services/lead-ingestion.service';
import { LeadIngestionProcessor } from './leads/workers/lead-ingestion.processor';
import { PipelineController } from './pipeline/controllers/pipeline.controller';
import { TasksController } from './tasks/controllers/tasks.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? 'redis',
        port: Number(process.env.REDIS_PORT ?? 6379),
      },
    }),
    BullModule.registerQueue({
      name: LEAD_INGESTION_QUEUE,
    }),
  ],
  controllers: [WebhooksController, LeadsController, PipelineController, TasksController],
  providers: [
    PrismaService,
    LeadIngestionService,
    LeadAssignmentEngine,
    LeadIngestionProcessor,
    AnalyticsService,
    JwtStrategy,
    WebhookRateLimitGuard,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
