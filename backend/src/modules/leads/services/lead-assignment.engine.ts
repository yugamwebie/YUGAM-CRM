import { Injectable, Logger } from '@nestjs/common';
import { CriteriaType, Prisma, UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

type AssignableLead = {
  id: string;
  orgId: string;
  source: string;
  campaignName: string | null;
  location: string | null;
};

@Injectable()
export class LeadAssignmentEngine {
  private readonly logger = new Logger(LeadAssignmentEngine.name);

  constructor(private readonly prisma: PrismaService) {}

  async assignLead(leadId: string): Promise<{ assignedUserId: string | null; mode: 'RULE' | 'ROUND_ROBIN' | 'UNASSIGNED' }> {
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findUnique({
        where: { id: leadId },
        select: {
          id: true,
          orgId: true,
          source: true,
          campaignName: true,
          location: true,
        },
      });

      if (!lead) {
        throw new Error(`Lead ${leadId} not found for assignment`);
      }

      const strictRule = await this.findStrictRuleMatch(tx, lead);
      if (strictRule) {
        await this.persistAssignment(tx, lead, strictRule.assignToUserId, 'RULE', strictRule.id);
        return { assignedUserId: strictRule.assignToUserId, mode: 'RULE' };
      }

      const roundRobinUser = await this.findRoundRobinRep(tx, lead.orgId);
      if (!roundRobinUser) {
        this.logger.warn(`No eligible representative available for lead ${lead.id}`);
        return { assignedUserId: null, mode: 'UNASSIGNED' };
      }

      await this.persistAssignment(tx, lead, roundRobinUser.id, 'ROUND_ROBIN');
      return { assignedUserId: roundRobinUser.id, mode: 'ROUND_ROBIN' };
    });
  }

  private async findStrictRuleMatch(tx: Prisma.TransactionClient, lead: AssignableLead) {
    const rules = await tx.assignmentRule.findMany({
      where: {
        orgId: lead.orgId,
        isActive: true,
      },
      orderBy: { priority: 'asc' },
      select: {
        id: true,
        criteriaType: true,
        criteriaValue: true,
        assignToUserId: true,
      },
    });

    return rules.find((rule) => this.matchesRule(rule.criteriaType, rule.criteriaValue, lead));
  }

  private matchesRule(criteriaType: CriteriaType, criteriaValue: Prisma.JsonValue, lead: AssignableLead): boolean {
    if (!criteriaValue || typeof criteriaValue !== 'object' || Array.isArray(criteriaValue)) {
      return false;
    }

    const matcher = criteriaValue as Record<string, string>;
    switch (criteriaType) {
      case CriteriaType.LOCATION:
        return Boolean(lead.location) && matcher.location?.toLowerCase() === lead.location?.toLowerCase();
      case CriteriaType.SOURCE:
        return matcher.source === lead.source;
      case CriteriaType.CAMPAIGN:
        return Boolean(lead.campaignName) && matcher.campaignName?.toLowerCase() === lead.campaignName?.toLowerCase();
      case CriteriaType.SOURCE_CAMPAIGN:
        return (
          matcher.source === lead.source &&
          Boolean(lead.campaignName) &&
          matcher.campaignName?.toLowerCase() === lead.campaignName?.toLowerCase()
        );
      default:
        return false;
    }
  }

  private async findRoundRobinRep(tx: Prisma.TransactionClient, orgId: string) {
    const reps = await tx.user.findMany({
      where: {
        orgId,
        role: UserRole.REP,
        status: UserStatus.ACTIVE,
      },
      select: {
        id: true,
        lastAssignedAt: true,
        maxCapacity: true,
        createdAt: true,
        _count: {
          select: {
            assignedLeads: {
              where: {
                stage: {
                  name: {
                    notIn: ['Won', 'Lost', 'Closed'],
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ lastAssignedAt: 'asc' }, { createdAt: 'asc' }],
    });

    return reps.find((rep) => rep._count.assignedLeads < rep.maxCapacity) ?? null;
  }

  private async persistAssignment(
    tx: Prisma.TransactionClient,
    lead: AssignableLead,
    userId: string,
    mode: 'RULE' | 'ROUND_ROBIN',
    matchedRuleId?: string,
  ) {
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        assignedTo: userId,
        lastContactedAt: new Date(),
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { lastAssignedAt: new Date() },
    });

    await tx.leadAssignmentHistory.create({
      data: {
        orgId: lead.orgId,
        leadId: lead.id,
        userId,
        assignmentMode: mode,
        matchedRuleId,
      },
    });

    await tx.activityLog.create({
      data: {
        leadId: lead.id,
        userId,
        actionType: 'ASSIGNED',
        content: {
          mode,
          matchedRuleId: matchedRuleId ?? null,
        },
      },
    });
  }
}
