import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHmac, timingSafeEqual } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { IncomingLeadPayload, IngestionResult } from '../dto/webhook-payload.dto';
import { LeadAssignmentEngine } from './lead-assignment.engine';

export const LEAD_INGESTION_QUEUE = 'lead-ingestion-queue';

@Injectable()
export class LeadIngestionService {
  private readonly logger = new Logger(LeadIngestionService.name);

  constructor(
    @InjectQueue(LEAD_INGESTION_QUEUE) private readonly leadQueue: Queue<IncomingLeadPayload>,
    private readonly prisma: PrismaService,
    private readonly leadAssignmentEngine: LeadAssignmentEngine,
  ) {}

  async verifySignature(rawBody: string, signature: string, secret: string): Promise<void> {
    const digest = createHmac('sha256', secret).update(rawBody).digest('hex');
    const expected = Buffer.from(digest, 'utf8');
    const received = Buffer.from(signature ?? '', 'utf8');

    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      throw new BadRequestException('Invalid webhook signature');
    }
  }

  async enqueueMetaLead(payload: IncomingLeadPayload) {
    await this.enqueue(payload, 'meta');
    return { success: true, data: { acknowledged: true, queue: LEAD_INGESTION_QUEUE } };
  }

  async enqueueWhatsAppLead(payload: IncomingLeadPayload) {
    await this.enqueue(payload, 'whatsapp');
    return { success: true, data: { acknowledged: true, queue: LEAD_INGESTION_QUEUE } };
  }

  async processLead(payload: IncomingLeadPayload): Promise<IngestionResult> {
    const normalizedEmail = this.normalizeEmail(payload.email);
    const normalizedPhone = this.normalizePhone(payload.phone);

    if (!normalizedEmail && !normalizedPhone) {
      throw new BadRequestException('Lead payload must include at least one unique identifier');
    }

    return this.prisma.$transaction(async (tx) => {
      const existingLead = await tx.lead.findFirst({
        where: {
          orgId: payload.orgId,
          OR: [
            ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
            ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
          ],
        },
        select: { id: true },
      });

      if (existingLead) {
        await tx.lead.update({
          where: { id: existingLead.id },
          data: {
            lastContactedAt: new Date(),
          },
        });

        await tx.activityLog.create({
          data: {
            leadId: existingLead.id,
            actionType: 'LEAD_DEDUPED',
            content: {
              source: payload.source,
              campaignName: payload.campaignName ?? null,
              receivedAt: payload.receivedAt,
              rawPayload: payload.rawPayload,
            },
          },
        });

        return { leadId: existingLead.id, deduplicated: true };
      }

      const defaultStage = await this.getDefaultStage(tx, payload.orgId);
      const createdLead = await tx.lead.create({
        data: {
          orgId: payload.orgId,
          firstName: payload.firstName.trim(),
          lastName: payload.lastName?.trim() || null,
          email: normalizedEmail,
          phone: normalizedPhone,
          source: payload.source,
          campaignName: payload.campaignName?.trim() || null,
          location: payload.location?.trim() || null,
          statusId: defaultStage.id,
        },
        select: { id: true },
      });

      await tx.activityLog.create({
        data: {
          leadId: createdLead.id,
          actionType: 'NOTE',
          content: {
            type: 'INGESTED',
            source: payload.source,
            receivedAt: payload.receivedAt,
            rawPayload: payload.rawPayload,
          },
        },
      });

      return { leadId: createdLead.id, deduplicated: false };
    }).then(async (result) => {
      if (!result.deduplicated) {
        await this.leadAssignmentEngine.assignLead(result.leadId);
      }

      return result;
    });
  }

  private async enqueue(payload: IncomingLeadPayload, source: 'meta' | 'whatsapp') {
    await this.leadQueue.add(`${source}-${payload.orgId}-${Date.now()}`, payload, {
      attempts: 5,
      removeOnComplete: 1000,
      removeOnFail: 5000,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });

    this.logger.debug(`Queued ${source} lead for org ${payload.orgId}`);
  }

  private normalizeEmail(email?: string) {
    return email?.trim().toLowerCase() || null;
  }

  private normalizePhone(phone?: string) {
    if (!phone) {
      return null;
    }

    const digits = phone.replace(/[^\d+]/g, '');
    if (!digits) {
      return null;
    }

    if (digits.startsWith('+')) {
      return digits;
    }

    if (digits.length === 10) {
      return `+1${digits}`;
    }

    return `+${digits}`;
  }

  private async getDefaultStage(tx: Prisma.TransactionClient, orgId: string) {
    const stage = await tx.pipelineStage.findFirst({
      where: {
        pipeline: {
          orgId,
          isDefault: true,
        },
      },
      orderBy: { orderIndex: 'asc' },
      select: { id: true },
    });

    if (!stage) {
      throw new Error(`Default pipeline stage missing for organization ${orgId}`);
    }

    return stage;
  }
}
