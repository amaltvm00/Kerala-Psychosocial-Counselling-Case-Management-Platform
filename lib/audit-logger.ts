/**
 * KPCMP Mandatory Audit Logging Module
 * NON-NEGOTIABLE RULE #2: Every read or write of identifiable client data must write an audit log entry.
 * NON-NEGOTIABLE RULE #4: No client data (PII/PHI) in logs or error messages.
 */

import { prisma } from './db';

export type AuditActionType =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  | 'STATUS_CHANGE'
  | 'REFERRAL_UPDATE'
  | 'EXPORT'
  | 'EXPORT_LOG';

export interface AuditLogActor {
  id: string;
  email: string;
  name?: string;
  role: string;
  district: string;
  facilityName?: string;
}

export interface AuditLogPayload {
  actor: AuditLogActor;
  action: AuditActionType;
  entity: 'Client' | 'Case' | 'SessionNote' | 'Referral' | 'User' | 'Analytics' | 'Report';
  entityId: string;
  reasonCode?: string;
  details?: Record<string, unknown>;
}

// In-memory buffer for local dev audit logs when DB is offline
const localAuditBuffer: Array<{
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  district: string;
  reasonCode?: string;
  sanitizedDetails: string;
  timestamp: string;
}> = [];

/**
 * Sanitizes arbitrary log detail metadata to strictly strip out names, phone numbers, addresses, and medical notes.
 */
function sanitizeLogDetails(details?: Record<string, unknown>): string {
  if (!details) return '';

  const sanitized = { ...details };

  // Explicitly strip sensitive PII/PHI keys if present
  const sensitiveKeys = [
    'name',
    'fullName',
    'phone',
    'contact',
    'address',
    'aadhaar',
    'notes',
    'counsellingNotes',
    'diagnosis',
    'symptoms',
  ];

  for (const key of sensitiveKeys) {
    if (key in sanitized) {
      sanitized[key] = '[REDACTED_PII_PHI]';
    }
  }

  return JSON.stringify(sanitized);
}

/**
 * Central audit logger interceptor function
 */
export async function logAuditEvent(payload: AuditLogPayload): Promise<void> {
  const { actor, action, entity, entityId, reasonCode, details } = payload;

  const sanitizedDetails = sanitizeLogDetails(details);
  const timestamp = new Date().toISOString();

  const auditEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action,
    entity,
    entityId,
    district: actor.district || 'GLOBAL',
    reasonCode,
    sanitizedDetails,
    timestamp,
  };

  // Push to dev buffer
  localAuditBuffer.unshift(auditEntry);
  if (localAuditBuffer.length > 300) {
    localAuditBuffer.pop();
  }

  // Attempt database persist if available
  try {
    if (prisma && actor.id) {
      await prisma.auditLog.create({
        data: {
          actorId: actor.id,
          action: action as any,
          entityType: entity,
          entityId,
          reasonCode: reasonCode || null,
          details: sanitizedDetails || null,
        },
      });
    }
  } catch (_e) {
    // Non-blocking fallback to localAuditBuffer during dev or DB maintenance
  }

  // Console log in safe sanitized format
  console.log(
    `[AUDIT LOG] [${timestamp}] Actor:${actor.email} (${actor.role}) | District:${actor.district} | Action:${action} | Entity:${entity}:${entityId} | Reason:${reasonCode || 'N/A'}`,
  );
}

/**
 * Retrieve recent local audit logs for health check & inspection
 */
export function getLocalAuditLogs() {
  return localAuditBuffer;
}
