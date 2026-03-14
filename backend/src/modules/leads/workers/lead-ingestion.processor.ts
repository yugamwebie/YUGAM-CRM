import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { IncomingLeadPayload } from '../dto/webhook-payload.dto';
import { LEAD_INGESTION_QUEUE, LeadIngestionService } from '../services/lead-ingestion.service';

@Processor(LEAD_INGESTION_QUEUE)
export class LeadIngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(LeadIngestionProcessor.name);

  constructor(private readonly leadIngestionService: LeadIngestionService) {
    super();
  }

  async process(job: Job<IncomingLeadPayload>) {
    this.logger.debug(`Processing queued lead job ${job.id}`);
    return this.leadIngestionService.processLead(job.data);
  }
}
