/**
 * KPCMP Server-Side Authorization & Scoping Helper
 * NON-NEGOTIABLE RULE #1: RBAC is enforced server-side on every query.
 * Every database query touching Client/Case/SessionNote data MUST be
 * scoped by the requester's role + district/institution.
 */

import { logAuditEvent } from './audit-logger';

export type UserRoleType = 'COUNSELLOR' | 'DISTRICT_COORDINATOR' | 'STATE_ADMIN' | 'SUPER_ADMIN';

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  role: UserRoleType;
  districtId: string | null;
  institutionId: string | null;
  facilityName?: string;
  status?: string;
  isActive?: boolean;
}

export interface CaseWhereClause {
  id?: string;
  districtId?: string;
  assignedCounsellorId?: string;
  status?: string;
  [key: string]: unknown;
}

/**
 * Standard Scoped Prisma Query Builder for Cases
 * Enforces strict role-based access rules across Kerala's 14 districts.
 *
 * - COUNSELLOR: Only cases explicitly assigned to session.userId
 * - DISTRICT_COORDINATOR: Only cases matching session.districtId
 * - STATE_ADMIN: Rejects un-audited raw identifiable query access (Must use getIdentifiableStateAdminCaseQuery)
 * - SUPER_ADMIN: Unrestricted access across all districts (audited)
 */
export function getScopedCaseQuery(
  session: AuthSession,
  additionalWhere: CaseWhereClause = {},
): CaseWhereClause {
  if (!session || !session.userId || !session.role) {
    throw new Error('401_UNAUTHORIZED: Valid authenticated user session required.');
  }

  const scopedWhere: CaseWhereClause = { ...additionalWhere };

  switch (session.role) {
    case 'COUNSELLOR':
      // COUNSELLOR: strictly restricted to cases assigned to session.userId
      if (!session.userId) {
        throw new Error('403_FORBIDDEN: Counsellor session missing userId claim.');
      }
      scopedWhere.assignedCounsellorId = session.userId;
      if (session.districtId) {
        scopedWhere.districtId = session.districtId;
      }
      break;

    case 'DISTRICT_COORDINATOR':
      // DISTRICT_COORDINATOR: strictly restricted to cases within session.districtId
      if (!session.districtId) {
        throw new Error('403_FORBIDDEN: District Coordinator session missing districtId claim.');
      }
      scopedWhere.districtId = session.districtId;
      break;

    case 'STATE_ADMIN':
      // STATE_ADMIN default query rule:
      // State Admins are required to call getIdentifiableStateAdminCaseQuery with a mandatory reasonCode
      // for identifiable drill-down. Raw un-audited queries default to requiring reasonCode.
      throw new Error(
        '403_FORBIDDEN_STATE_ADMIN_DRILLDOWN_REQUIRED: State Administrators must provide an explicit reasonCode via getIdentifiableStateAdminCaseQuery for identifiable case access.',
      );

    case 'SUPER_ADMIN':
      // SUPER_ADMIN: State-wide visibility across all 14 districts
      break;

    default:
      throw new Error(`403_FORBIDDEN: Unrecognized role '${session.role}'`);
  }

  return scopedWhere;
}

/**
 * Explicitly-named function required for STATE_ADMIN & SUPER_ADMIN identifiable case drill-down.
 * MANDATORY REQUIREMENT: `reasonCode` parameter is REQUIRED (not optional) at the type level.
 * Automatically writes an AuditLog entry upon call.
 */
export async function getIdentifiableStateAdminCaseQuery(
  session: AuthSession,
  reasonCode: string, // REQUIRED at type level
  additionalWhere: CaseWhereClause = {},
): Promise<CaseWhereClause> {
  if (!session || !session.userId) {
    throw new Error('401_UNAUTHORIZED: Valid authenticated user session required.');
  }

  if (session.role !== 'STATE_ADMIN' && session.role !== 'SUPER_ADMIN') {
    throw new Error(
      `403_FORBIDDEN: Role '${session.role}' is not authorized to invoke state administrator drill-down.`,
    );
  }

  if (!reasonCode || typeof reasonCode !== 'string' || reasonCode.trim().length === 0) {
    throw new Error(
      '400_BAD_REQUEST: Mandated reasonCode is required at type level for state administrator drill-down.',
    );
  }

  // Mandatory Audit Log write
  await logAuditEvent({
    actor: {
      id: session.userId,
      email: session.email,
      name: session.name,
      role: session.role,
      district: session.districtId || 'ALL_DISTRICTS',
      facilityName: session.facilityName || 'STATE_OFFICE',
    },
    action: 'READ',
    entity: 'Case',
    entityId: additionalWhere.id || 'MULTI_CASE_DRILLDOWN',
    reasonCode: reasonCode.trim(),
    details: {
      drilldownType: 'STATE_ADMIN_IDENTIFIABLE_ACCESS',
      filterTarget: additionalWhere,
    },
  });

  return { ...additionalWhere };
}

/**
 * Helper to verify if a user session is allowed to view a specific case record
 */
export function isAuthorizedForCase(session: AuthSession, targetCase: { districtId: string; assignedCounsellorId: string }): boolean {
  if (session.role === 'SUPER_ADMIN') return true;
  if (session.role === 'DISTRICT_COORDINATOR') {
    return session.districtId === targetCase.districtId;
  }
  if (session.role === 'COUNSELLOR') {
    return targetCase.assignedCounsellorId === session.userId && (!session.districtId || session.districtId === targetCase.districtId);
  }
  return false;
}

/**
 * Validates if a user account is active.
 * Rejects login or query attempts for deactivated accounts.
 */
export function validateUserActive(user: { status?: string; isActive?: boolean; email?: string }): void {
  if (user.status === 'DEACTIVATED' || user.isActive === false) {
    throw new Error('403_FORBIDDEN_USER_DEACTIVATED: Deactivated user account cannot authenticate or access KPCMP resources.');
  }
}

/**
 * Validates case reassignment boundaries for District Coordinators.
 * Prevents coordinators from reassigning cases outside their district or assigning counsellors from other districts.
 */
export function canCoordinatorReassignCase(
  session: AuthSession,
  targetCase: { districtId: string },
  newCounsellor: { districtId: string }
): boolean {
  if (!session || !session.userId) {
    throw new Error('401_UNAUTHORIZED: Valid authenticated user session required.');
  }

  // Deactivated user check
  validateUserActive(session as any);

  if (session.role === 'SUPER_ADMIN') {
    return true;
  }

  if (session.role === 'DISTRICT_COORDINATOR') {
    if (!session.districtId) {
      throw new Error('403_FORBIDDEN: District Coordinator session missing districtId claim.');
    }

    if (session.districtId !== targetCase.districtId) {
      throw new Error(`403_FORBIDDEN_DISTRICT_MISMATCH: District Coordinator (${session.districtId}) cannot reassign case belonging to district ${targetCase.districtId}.`);
    }

    if (session.districtId !== newCounsellor.districtId) {
      throw new Error(`403_FORBIDDEN_DISTRICT_MISMATCH: Cannot assign counsellor from district ${newCounsellor.districtId} to case in district ${session.districtId}.`);
    }

    return true;
  }

  throw new Error(`403_FORBIDDEN: Role '${session.role}' is not authorized to reassign case records.`);
}

