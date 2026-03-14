import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { JwtStrategy } from '../common/auth/jwt.strategy';
import { LeadAssignmentEngine } from './leads/services/lead-assignment.engine';
import { LEAD_INGESTION_QUEUE, LeadIngestionService } from './leads/services/lead-ingestion.service';
import { LeadIngestionProcessor } from './leads/workers/lead-ingestion.processor';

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
  providers: [PrismaService, LeadIngestionService, LeadAssignmentEngine, LeadIngestionProcessor, JwtStrategy],
})
export class WorkerAppModule {}
