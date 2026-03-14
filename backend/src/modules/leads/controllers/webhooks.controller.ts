import { Body, Controller, Headers, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { LeadSource } from '@prisma/client';
import { Public } from '../../../common/auth/public.decorator';
import { WebhookRateLimitGuard } from '../../../common/guards/webhook-rate-limit.guard';
import { LeadIngestionService } from '../services/lead-ingestion.service';

@Controller('/api/v1/webhooks')
@Public()
@UseGuards(WebhookRateLimitGuard)
export class WebhooksController {
  constructor(private readonly leadIngestionService: LeadIngestionService) {}

  @Post('meta')
  @Public()
  @HttpCode(200)
  async handleMetaWebhook(
    @Req() req: Request & { rawBody?: string },
    @Body() body: Record<string, unknown>,
    @Headers('x-meta-signature') signature: string,
  ) {
    await this.leadIngestionService.verifySignature(
      req.rawBody ?? JSON.stringify(body),
      signature,
      process.env.META_WEBHOOK_SECRET ?? '',
    );

    return this.leadIngestionService.enqueueMetaLead({
      orgId: String(body.orgId),
      source: LeadSource.META_ADS,
      firstName: String(body.firstName ?? body.full_name ?? 'Unknown'),
      lastName: body.lastName ? String(body.lastName) : undefined,
      email: body.email ? String(body.email) : undefined,
      phone: body.phone ? String(body.phone) : undefined,
      campaignName: body.campaignName ? String(body.campaignName) : undefined,
      location: body.location ? String(body.location) : undefined,
      rawPayload: body,
      receivedAt: new Date().toISOString(),
    });
  }

  @Post('whatsapp')
  @Public()
  @HttpCode(200)
  async handleWhatsAppWebhook(
    @Req() req: Request & { rawBody?: string },
    @Body() body: Record<string, unknown>,
    @Headers('x-whatsapp-signature') signature: string,
  ) {
    await this.leadIngestionService.verifySignature(
      req.rawBody ?? JSON.stringify(body),
      signature,
      process.env.WHATSAPP_WEBHOOK_SECRET ?? '',
    );

    return this.leadIngestionService.enqueueWhatsAppLead({
      orgId: String(body.orgId),
      source: LeadSource.WHATSAPP,
      firstName: String(body.firstName ?? body.profile_name ?? 'Unknown'),
      lastName: body.lastName ? String(body.lastName) : undefined,
      email: body.email ? String(body.email) : undefined,
      phone: body.phone ? String(body.phone) : undefined,
      campaignName: body.campaignName ? String(body.campaignName) : undefined,
      location: body.location ? String(body.location) : undefined,
      rawPayload: body,
      receivedAt: new Date().toISOString(),
    });
  }
}
