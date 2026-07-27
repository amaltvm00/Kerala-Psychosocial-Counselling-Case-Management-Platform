/**
 * KPCMP Central Referral State Machine & SLA Management Module
 * NON-NEGOTIABLE RULE #6: Every state-changing workflow transition must be logged
 * with actor + timestamp + reason, and implemented through one central state-machine module.
 */

import { AuthSession } from './auth-scoping';
import { logAuditEvent } from './audit-logger';

export type ReferralStatusType = 'RAISED' | 'ACCEPTED' | 'COMPLETED' | 'DECLINED';

export interface ReferralRecord {
  id: string;
  caseId: string;
  caseNumber: string;
  clientDisplayName: string;
  districtId: string;
  fromUserId: string;
  fromUserName: string;
  toUserId?: string | null;
  toUserName?: string | null;
  toInstitutionId?: string | null;
  toInstitutionName?: string | null;
  toExternalEntity?: string | null; // Free-text for Tele-MANAS, NIMHANS, NGO, Hospital
  status: ReferralStatusType;
  reason: string;
  raisedAt: string; // ISO date string
  slaDueAt: string; // ISO date string
  resolvedAt?: string | null;
  updatedAt: string;
  statusHistory: Array<{
    fromStatus: ReferralStatusType;
    toStatus: ReferralStatusType;
    actorId: string;
    actorName: string;
    reason: string;
    timestamp: string;
  }>;
}

// System Configurable Default SLA Hours (Default: 72 Hours)
let configurableDefaultSlaHours = 72;

export function getSystemSlaHours(): number {
  return configurableDefaultSlaHours;
}

export function setSystemSlaHours(hours: number): number {
  if (hours <= 0) {
    throw new Error('400_BAD_REQUEST: SLA duration must be a positive integer in hours.');
  }
  configurableDefaultSlaHours = hours;
  return configurableDefaultSlaHours;
}

/**
 * Calculates slaDueAt DateTime based on raisedAt + SLA hours
 */
export function calculateSlaDueDate(raisedAt: Date = new Date(), slaHours: number = configurableDefaultSlaHours): Date {
  const dueDate = new Date(raisedAt.getTime());
  dueDate.setHours(dueDate.getHours() + slaHours);
  return dueDate;
}

export interface SlaComplianceResult {
  isBreached: boolean;
  hoursElapsed: number;
  hoursRemaining: number;
  badgeStatus: 'ON_TIME' | 'NEAR_BREACH' | 'BREACHED' | 'RESOLVED_IN_SLA' | 'RESOLVED_OVERDUE';
}

/**
 * Calculates SLA compliance metrics for a referral.
 *
 * TRADEOFF EXPLANATION (On-Dashboard-Load vs Cron):
 * On-Dashboard-Load computation calculates SLA status dynamically whenever queries are run.
 * This guarantees real-time accuracy without needing background process managers, Redis, or cron workers
 * on stateless cloud infrastructure like Cloud Run.
 */
export function checkSlaCompliance(referral: ReferralRecord, now: Date = new Date()): SlaComplianceResult {
  const raisedAt = new Date(referral.raisedAt);
  const slaDueAt = new Date(referral.slaDueAt);
  const isResolved = referral.status === 'COMPLETED' || referral.status === 'DECLINED';
  const effectiveEnd = isResolved && referral.resolvedAt ? new Date(referral.resolvedAt) : now;

  const totalSlaMs = slaDueAt.getTime() - raisedAt.getTime();
  const elapsedMs = effectiveEnd.getTime() - raisedAt.getTime();
  const remainingMs = slaDueAt.getTime() - effectiveEnd.getTime();

  const hoursElapsed = Math.round((elapsedMs / (1000 * 60 * 60)) * 10) / 10;
  const hoursRemaining = Math.round((remainingMs / (1000 * 60 * 60)) * 10) / 10;

  let isBreached = false;
  let badgeStatus: SlaComplianceResult['badgeStatus'] = 'ON_TIME';

  if (isResolved) {
    if (effectiveEnd > slaDueAt) {
      isBreached = true;
      badgeStatus = 'RESOLVED_OVERDUE';
    } else {
      badgeStatus = 'RESOLVED_IN_SLA';
    }
  } else {
    if (now > slaDueAt) {
      isBreached = true;
      badgeStatus = 'BREACHED';
    } else if (remainingMs < totalSlaMs * 0.25) {
      // Less than 25% of SLA window remaining
      badgeStatus = 'NEAR_BREACH';
    } else {
      badgeStatus = 'ON_TIME';
    }
  }

  return {
    isBreached,
    hoursElapsed,
    hoursRemaining,
    badgeStatus,
  };
}

/**
 * Valid transitions table for Referral State Machine
 * Flow: RAISED -> ACCEPTED -> COMPLETED / DECLINED
 * Note: RAISED can also be directly DECLINED if destination cannot handle intake.
 */
const VALID_TRANSITIONS: Record<ReferralStatusType, ReferralStatusType[]> = {
  RAISED: ['ACCEPTED', 'DECLINED'],
  ACCEPTED: ['COMPLETED', 'DECLINED'],
  COMPLETED: [], // Terminal state
  DECLINED: [],  // Terminal state
};

/**
 * Central State Machine transition function
 */
export async function transitionReferralStatus(
  referral: ReferralRecord,
  toStatus: ReferralStatusType,
  actor: AuthSession,
  reason: string,
): Promise<ReferralRecord> {
  if (!reason || reason.trim().length === 0) {
    throw new Error('400_BAD_REQUEST: State transition reason is mandatory for audit history.');
  }

  const allowed = VALID_TRANSITIONS[referral.status];
  if (!allowed || !allowed.includes(toStatus)) {
    throw new Error(
      `400_INVALID_STATE_TRANSITION: Invalid referral transition from '${referral.status}' to '${toStatus}'. Valid next states: [${allowed?.join(', ') || 'NONE'}]`,
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();

  // Record history entry
  const historyEntry = {
    fromStatus: referral.status,
    toStatus,
    actorId: actor.userId,
    actorName: actor.name,
    reason: reason.trim(),
    timestamp: nowIso,
  };

  referral.status = toStatus;
  referral.updatedAt = nowIso;
  if (toStatus === 'COMPLETED' || toStatus === 'DECLINED') {
    referral.resolvedAt = nowIso;
  }
  referral.statusHistory.push(historyEntry);

  // Mandatory Audit Log write
  await logAuditEvent({
    actor: {
      id: actor.userId,
      email: actor.email,
      name: actor.name,
      role: actor.role,
      district: actor.districtId || 'GLOBAL',
      facilityName: actor.facilityName,
    },
    action: 'REFERRAL_UPDATE',
    entity: 'Referral',
    entityId: referral.id,
    reasonCode: `REFERRAL_TRANSITION_${toStatus}`,
    details: {
      caseId: referral.caseId,
      fromStatus: historyEntry.fromStatus,
      toStatus: historyEntry.toStatus,
      transitionReason: historyEntry.reason,
    },
  });

  return referral;
}
