import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async refreshDailySnapshots(orgId: string, snapshotDate = new Date()) {
    await this.prisma.$executeRawUnsafe(
      `
      INSERT INTO analytics_snapshots (
        id, org_id, source, lead_count, won_count, conversion_rate,
        average_response_mins, campaign_spend, total_won_value, roi_percent,
        snapshot_date, created_at
      )
      SELECT
        gen_random_uuid(),
        l.org_id,
        l.source,
        COUNT(*)::int AS lead_count,
        COUNT(*) FILTER (WHERE ps.name = 'Won')::int AS won_count,
        COALESCE(
          COUNT(*) FILTER (WHERE ps.name = 'Won')::decimal / NULLIF(COUNT(*), 0)::decimal,
          0
        ) AS conversion_rate,
        COALESCE(AVG(EXTRACT(EPOCH FROM (first_touch.timestamp - l.created_at)) / 60), 0) AS average_response_mins,
        0::decimal(14,2) AS campaign_spend,
        COALESCE(SUM(l.value) FILTER (WHERE ps.name = 'Won'), 0)::decimal(14,2) AS total_won_value,
        0::decimal(10,2) AS roi_percent,
        $2::date AS snapshot_date,
        NOW()
      FROM leads l
      JOIN pipeline_stages ps ON ps.id = l.status_id
      LEFT JOIN LATERAL (
        SELECT al.timestamp
        FROM activity_logs al
        WHERE al.lead_id = l.id
        ORDER BY al.timestamp ASC
        LIMIT 1
      ) first_touch ON true
      WHERE l.org_id = $1
      GROUP BY l.org_id, l.source
      ON CONFLICT (org_id, source, snapshot_date)
      DO UPDATE SET
        lead_count = EXCLUDED.lead_count,
        won_count = EXCLUDED.won_count,
        conversion_rate = EXCLUDED.conversion_rate,
        average_response_mins = EXCLUDED.average_response_mins,
        campaign_spend = EXCLUDED.campaign_spend,
        total_won_value = EXCLUDED.total_won_value,
        roi_percent = CASE
          WHEN EXCLUDED.campaign_spend = 0 THEN 0
          ELSE ((EXCLUDED.total_won_value - EXCLUDED.campaign_spend) / EXCLUDED.campaign_spend) * 100
        END;
      `,
      orgId,
      snapshotDate,
    );
  }
}
