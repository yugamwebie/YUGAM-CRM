import { LeadSource } from '@prisma/client';

export interface IncomingLeadPayload {
  orgId: string;
  source: LeadSource;
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  campaignName?: string;
  location?: string;
  rawPayload: Record<string, unknown>;
  receivedAt: string;
}

export interface IngestionResult {
  leadId: string;
  deduplicated: boolean;
}
