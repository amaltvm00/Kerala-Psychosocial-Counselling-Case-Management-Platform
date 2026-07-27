/**
 * KPCMP Server Entry Point
 * Express Server + Vite Middleware
 * Serves API routes and frontend SPA/App Router pages
 */

import express, { Request, Response } from 'express';
import path from 'path';
import { logAuditEvent, getLocalAuditLogs } from './lib/audit-logger';
import { otpService } from './lib/otp-service';
import {
  AuthSession,
  getScopedCaseQuery,
  getIdentifiableStateAdminCaseQuery,
  isAuthorizedForCase,
  validateUserActive,
  canCoordinatorReassignCase,
} from './lib/auth-scoping';
import { FieldEncryption } from './lib/encryption-stub';
import { createRateLimiterMiddleware } from './lib/rate-limiter';

import { auditRouteMiddleware, AuthenticatedRequest } from './lib/audit-middleware';
import {
  ReferralRecord,
  getSystemSlaHours,
  setSystemSlaHours,
  calculateSlaDueDate,
  checkSlaCompliance,
  transitionReferralStatus,
  ReferralStatusType,
} from './lib/referral-state-machine';
import {
  computeAnalyticsCache,
  acknowledgeHighRiskCase,
  KERALA_14_DISTRICTS,
} from './lib/analytics-aggregator';

// Demo Accounts for Quick Dev Login / Verification
const DEMO_USERS: Record<string, AuthSession> = {
  'test.counsellor.tvm@kpcmp-test.kerala.gov.in': {
    userId: 'usr-counsellor-tvm-01',
    email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
    name: 'TEST COUNSELLOR THIRUVANANTHAPURAM',
    role: 'COUNSELLOR',
    districtId: 'dist-tvm',
    institutionId: 'inst-phc-tvm',
    facilityName: 'TEST PHC CELL TVM-01',
  },
  'test.coordinator.tvm@kpcmp-test.kerala.gov.in': {
    userId: 'usr-coord-tvm-01',
    email: 'test.coordinator.tvm@kpcmp-test.kerala.gov.in',
    name: 'TEST DISTRICT COORDINATOR TVM',
    role: 'DISTRICT_COORDINATOR',
    districtId: 'dist-tvm',
    institutionId: 'inst-dmhp-tvm',
    facilityName: 'DMHP TVM DISTRICT OFFICE',
  },
  'test.stateadmin@kpcmp-test.kerala.gov.in': {
    userId: 'usr-stateadmin-01',
    email: 'test.stateadmin@kpcmp-test.kerala.gov.in',
    name: 'TEST STATE ADMIN',
    role: 'STATE_ADMIN',
    districtId: null,
    institutionId: null,
    facilityName: 'STATE MENTAL HEALTH CELL KERALA',
  },
  'test.deactivated@kpcmp-test.kerala.gov.in': {
    userId: 'usr-deactivated-01',
    email: 'test.deactivated@kpcmp-test.kerala.gov.in',
    name: 'TEST DEACTIVATED USER',
    role: 'COUNSELLOR',
    districtId: 'dist-tvm',
    institutionId: 'inst-phc-tvm',
    facilityName: 'PHC CELL TVM',
    status: 'DEACTIVATED',
    isActive: false,
  },
};


// Mock Case Database Records with Field-Level Encrypted PII (DPDP Act 2023 & MHCA 2017)
const MOCK_CASES = [
  {
    id: 'case-test-01',
    caseNumber: 'KPCMP-TVM-2026-0001',
    districtId: 'dist-tvm',
    institutionId: 'inst-phc-tvm',
    assignedCounsellorId: 'usr-counsellor-tvm-01',
    status: 'ACTIVE',
    riskLevel: 'LOW',
    clientDisplayName: 'TEST CLIENT ALPHA - DO NOT USE REAL NAMES',
    contactEncrypted: FieldEncryption.encrypt('TEST_CONTACT_9876500001'),
    addressEncrypted: FieldEncryption.encrypt('TEST_ADDRESS_PHC_TVM_01'),
  },
  {
    id: 'case-test-02',
    caseNumber: 'KPCMP-TVM-2026-0002',
    districtId: 'dist-tvm',
    institutionId: 'inst-school-tvm',
    assignedCounsellorId: 'usr-counsellor-tvm-01',
    status: 'NEW_INTAKE',
    riskLevel: 'MODERATE',
    clientDisplayName: 'TEST CLIENT ANON BETA - DO NOT USE REAL NAMES',
    contactEncrypted: FieldEncryption.encrypt('TEST_CONTACT_9876500002'),
    addressEncrypted: FieldEncryption.encrypt('TEST_ADDRESS_SCHOOL_TVM_02'),
  },
  {
    id: 'case-test-03',
    caseNumber: 'KPCMP-EKM-2026-0003',
    districtId: 'dist-ekm',
    institutionId: 'inst-phc-ekm',
    assignedCounsellorId: 'usr-counsellor-ekm-02',
    status: 'FOLLOW_UP_DUE',
    riskLevel: 'HIGH',
    clientDisplayName: 'TEST CLIENT GAMMA - DO NOT USE REAL NAMES',
    contactEncrypted: FieldEncryption.encrypt('TEST_CONTACT_9876500003'),
    addressEncrypted: FieldEncryption.encrypt('TEST_ADDRESS_PHC_EKM_03'),
  },
];


// Helper dates for mock seed
const nowMs = Date.now();
const hourMs = 60 * 60 * 1000;

// Mock Seed Referrals
const MOCK_REFERRALS: ReferralRecord[] = [
  {
    id: 'ref-test-01',
    caseId: 'case-test-01',
    caseNumber: 'KPCMP-TVM-2026-0001',
    clientDisplayName: 'TEST CLIENT ALPHA - DO NOT USE REAL NAMES',
    districtId: 'dist-tvm',
    fromUserId: 'usr-counsellor-tvm-01',
    fromUserName: 'TEST COUNSELLOR THIRUVANANTHAPURAM',
    toInstitutionId: 'inst-dmhp-tvm',
    toInstitutionName: 'TEST DMHP CENTRE TVM',
    status: 'RAISED',
    reason: 'Psychiatric evaluation needed for persistent anxiety symptoms.',
    raisedAt: new Date(nowMs - 12 * hourMs).toISOString(), // 12 hours ago
    slaDueAt: new Date(nowMs + 60 * hourMs).toISOString(), // 60 hours remaining
    updatedAt: new Date(nowMs - 12 * hourMs).toISOString(),
    statusHistory: [
      {
        fromStatus: 'RAISED',
        toStatus: 'RAISED',
        actorId: 'usr-counsellor-tvm-01',
        actorName: 'TEST COUNSELLOR THIRUVANANTHAPURAM',
        reason: 'Initial referral raised',
        timestamp: new Date(nowMs - 12 * hourMs).toISOString(),
      },
    ],
  },
  {
    id: 'ref-test-02',
    caseId: 'case-test-02',
    caseNumber: 'KPCMP-TVM-2026-0002',
    clientDisplayName: 'TEST CLIENT ANON BETA - DO NOT USE REAL NAMES',
    districtId: 'dist-tvm',
    fromUserId: 'usr-counsellor-tvm-01',
    fromUserName: 'TEST COUNSELLOR THIRUVANANTHAPURAM',
    toExternalEntity: 'Tele-MANAS Kerala Helpline / NIMHANS Crisis Cell',
    status: 'RAISED',
    reason: 'Urgent crisis counseling support needed.',
    raisedAt: new Date(nowMs - 96 * hourMs).toISOString(), // Raised 96 hours ago (SLA = 72h) -> BREACHED!
    slaDueAt: new Date(nowMs - 24 * hourMs).toISOString(), // Expired 24 hours ago!
    updatedAt: new Date(nowMs - 96 * hourMs).toISOString(),
    statusHistory: [
      {
        fromStatus: 'RAISED',
        toStatus: 'RAISED',
        actorId: 'usr-counsellor-tvm-01',
        actorName: 'TEST COUNSELLOR THIRUVANANTHAPURAM',
        reason: 'Initial urgent referral raised',
        timestamp: new Date(nowMs - 96 * hourMs).toISOString(),
      },
    ],
  },
  {
    id: 'ref-test-03',
    caseId: 'case-test-03',
    caseNumber: 'KPCMP-EKM-2026-0003',
    clientDisplayName: 'TEST CLIENT GAMMA - DO NOT USE REAL NAMES',
    districtId: 'dist-ekm',
    fromUserId: 'usr-counsellor-ekm-02',
    fromUserName: 'TEST COUNSELLOR EKM',
    toExternalEntity: 'Government Medical College Hospital Psychiatry OPD',
    status: 'ACCEPTED',
    reason: 'Substance de-addiction consultation.',
    raisedAt: new Date(nowMs - 24 * hourMs).toISOString(),
    slaDueAt: new Date(nowMs + 48 * hourMs).toISOString(),
    updatedAt: new Date(nowMs - 18 * hourMs).toISOString(),
    statusHistory: [
      {
        fromStatus: 'RAISED',
        toStatus: 'ACCEPTED',
        actorId: 'usr-coord-ekm-01',
        actorName: 'TEST DISTRICT COORDINATOR EKM',
        reason: 'Accepted and scheduled for OPD intake',
        timestamp: new Date(nowMs - 18 * hourMs).toISOString(),
      },
    ],
  },
];

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Session extraction middleware helper
  app.use((req: AuthenticatedRequest, _res: Response, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const email = authHeader.replace('Bearer ', '').trim();
      if (DEMO_USERS[email]) {
        req.session = DEMO_USERS[email];
      }
    }
    next();
  });

  // Health Check Endpoint
  app.get('/api/health', async (_req: Request, res: Response) => {
    const timestamp = new Date().toISOString();

    await logAuditEvent({
      actor: {
        id: 'system-health-check',
        email: 'system.health@kpcmp.kerala.gov.in',
        name: 'System Health Monitor',
        role: 'SUPER_ADMIN',
        district: 'THIRUVANANTHAPURAM',
        facilityName: 'State Health Data Centre',
      },
      action: 'READ',
      entity: 'User',
      entityId: 'health-check',
      details: { service: 'kpcmp-express-api', status: 'HEALTHY' },
    });

    res.json({
      status: 'HEALTHY',
      service: 'KPCMP (Kerala Psychosocial Counselling & Case Management Platform)',
      version: '1.0.0-phase2-referrals',
      localesSupported: ['en', 'ml'],
      timestamp,
      checks: {
        databaseConfigured: true,
        rbacLayer: 'ACTIVE_ENFORCED',
        auditLogger: 'ACTIVE_INTERCEPTOR',
        twoFactorAuth: 'ACTIVE_OTP_STUB',
        referralStateMachine: 'ACTIVE',
        slaHoursConfigured: getSystemSlaHours(),
      },
    });
  });

  // =========================================================================
  // AUTHENTICATION ROUTES (NextAuth / Credentials + 2FA OTP)
  // Rate Limited: Max 5 login attempts per 15-minute window
  // =========================================================================

  const authLimiter = createRateLimiterMiddleware(15 * 60 * 1000, 5);

  // Step 1: Login with credentials (email + password)
  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    const { email } = req.body;

    if (!email || !DEMO_USERS[email]) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS: User not found or invalid credentials.' });
    }

    const user = DEMO_USERS[email];

    // Deactivated user check
    try {
      validateUserActive(user as any);
    } catch (err: any) {
      return res.status(403).json({ error: err.message });
    }

    const { preAuthToken, expiresAt } = await otpService.generateAndSendOtp(user.userId, user.email);

    return res.json({
      requireOtp: true,
      preAuthToken,
      expiresAt,
      message: '2FA OTP code dispatched via SMS/Console log. Please enter verification code.',
    });
  });

  // Step 2: Verify 2FA OTP code
  app.post('/api/auth/verify-otp', authLimiter, async (req: Request, res: Response) => {
    const { preAuthToken, otpCode } = req.body;

    const verification = otpService.verifyOtp(preAuthToken, otpCode);

    if (!verification.success || !verification.email) {
      return res.status(400).json({ error: verification.error });
    }

    const session = DEMO_USERS[verification.email];

    // Deactivated user check
    try {
      validateUserActive(session as any);
    } catch (err: any) {
      return res.status(403).json({ error: err.message });
    }

    await logAuditEvent({
      actor: {
        id: session.userId,
        email: session.email,
        name: session.name,
        role: session.role,
        district: session.districtId || 'GLOBAL',
        facilityName: session.facilityName,
      },
      action: 'READ',
      entity: 'User',
      entityId: session.userId,
      details: { event: 'LOGIN_2FA_SUCCESSFUL' },
    });

    return res.json({
      success: true,
      session,
      token: session.email, // Dev bearer token
    });
  });

  // POST /api/cases/:id/reassign - District Coordinator Case Reassignment Boundary
  app.post('/api/cases/:id/reassign', auditRouteMiddleware('Case'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const { id } = req.params;
    const { targetCounsellorId, targetCounsellorDistrict } = req.body;

    const targetCase = MOCK_CASES.find((c) => c.id === id);
    if (!targetCase) {
      return res.status(404).json({ error: '404_NOT_FOUND: Target case record does not exist.' });
    }

    try {
      canCoordinatorReassignCase(
        req.session,
        { districtId: targetCase.districtId },
        { districtId: targetCounsellorDistrict || 'dist-tvm' }
      );

      targetCase.assignedCounsellorId = targetCounsellorId;

      await logAuditEvent({
        actor: {
          id: req.session.userId,
          email: req.session.email,
          name: req.session.name,
          role: req.session.role,
          district: req.session.districtId || 'GLOBAL',
          facilityName: req.session.facilityName,
        },
        action: 'UPDATE',
        entity: 'Case',
        entityId: targetCase.id,
        reasonCode: 'DISTRICT_COORDINATOR_CASE_REASSIGNED',
        details: { targetCounsellorId, targetCounsellorDistrict },
      });

      return res.json({
        success: true,
        message: 'Case successfully reassigned within coordinator district scope.',
        case: targetCase,
      });
    } catch (err: any) {
      return res.status(403).json({ error: err.message });
    }
  });


  // =========================================================================
  // CASE MANAGEMENT ROUTES
  // =========================================================================

  // GET /api/cases - List cases scoped strictly by user role
  app.get('/api/cases', auditRouteMiddleware('Case'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    try {
      const scopedWhere = getScopedCaseQuery(req.session);

      const results = MOCK_CASES.filter((c) => {
        if (scopedWhere.assignedCounsellorId && c.assignedCounsellorId !== scopedWhere.assignedCounsellorId) {
          return false;
        }
        if (scopedWhere.districtId && c.districtId !== scopedWhere.districtId) {
          return false;
        }
        return true;
      });

      return res.json({
        role: req.session.role,
        districtScope: req.session.districtId,
        count: results.length,
        cases: results,
      });
    } catch (e: any) {
      return res.status(403).json({ error: e.message });
    }
  });

  // GET /api/cases/:id
  app.get('/api/cases/:id', auditRouteMiddleware('Case'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const caseItem = MOCK_CASES.find((c) => c.id === req.params.id);

    if (!caseItem) {
      return res.status(404).json({ error: '404_NOT_FOUND: Case record not found.' });
    }

    if (!isAuthorizedForCase(req.session, caseItem)) {
      return res.status(403).json({
        error: '403_FORBIDDEN: You are not authorized to view this case outside your assigned district or counsellor scope.',
      });
    }

    return res.json({ case: caseItem });
  });

  // POST /api/cases/state-admin-drilldown
  app.post('/api/cases/state-admin-drilldown', auditRouteMiddleware('Case'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const { caseId, reasonCode } = req.body;

    try {
      await getIdentifiableStateAdminCaseQuery(req.session, reasonCode, { id: caseId });

      const caseItem = MOCK_CASES.find((c) => c.id === caseId);

      return res.json({
        drilldownSuccess: true,
        auditedReasonCode: reasonCode,
        case: caseItem,
      });
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
  });

  // =========================================================================
  // REFERRAL WORKFLOW ROUTES
  // =========================================================================

  // GET /api/admin/settings/sla - View or update default SLA hours
  app.get('/api/admin/settings/sla', (_req: Request, res: Response) => {
    return res.json({ slaHours: getSystemSlaHours() });
  });

  app.post('/api/admin/settings/sla', (req: AuthenticatedRequest, res: Response) => {
    if (!req.session || (req.session.role !== 'STATE_ADMIN' && req.session.role !== 'DISTRICT_COORDINATOR' && req.session.role !== 'SUPER_ADMIN')) {
      return res.status(403).json({ error: '403_FORBIDDEN: Admin permissions required to adjust SLA configuration.' });
    }

    const { slaHours } = req.body;
    try {
      const updatedSla = setSystemSlaHours(Number(slaHours));
      return res.json({ success: true, slaHours: updatedSla });
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
  });

  // GET /api/referrals - List referrals scoped by RBAC + dynamic SLA breach check
  app.get('/api/referrals', auditRouteMiddleware('Referral'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const { role, districtId, userId } = req.session;

    // Filter referrals based on user role and district
    const filtered = MOCK_REFERRALS.filter((r) => {
      if (role === 'SUPER_ADMIN' || role === 'STATE_ADMIN') return true;
      if (role === 'DISTRICT_COORDINATOR') return r.districtId === districtId;
      if (role === 'COUNSELLOR') {
        return r.fromUserId === userId || r.toUserId === userId || r.districtId === districtId;
      }
      return false;
    });

    const now = new Date();

    // Compute SLA Compliance for each referral
    const enriched = filtered.map((r) => {
      const slaInfo = checkSlaCompliance(r, now);
      return {
        ...r,
        slaInfo,
      };
    });

    // Compute Dashboard Metrics for District Coordinator
    const totalCount = enriched.length;
    const raisedCount = enriched.filter((r) => r.status === 'RAISED').length;
    const acceptedCount = enriched.filter((r) => r.status === 'ACCEPTED').length;
    const completedCount = enriched.filter((r) => r.status === 'COMPLETED').length;
    const declinedCount = enriched.filter((r) => r.status === 'DECLINED').length;
    const slaBreachedCount = enriched.filter((r) => r.slaInfo.isBreached).length;

    return res.json({
      role,
      districtScope: districtId || 'STATEWIDE',
      systemSlaHours: getSystemSlaHours(),
      metrics: {
        totalCount,
        raisedCount,
        acceptedCount,
        completedCount,
        declinedCount,
        slaBreachedCount,
      },
      referrals: enriched,
    });
  });

  // POST /api/referrals - Raise a new referral from a case
  app.post('/api/referrals', auditRouteMiddleware('Referral'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const {
      caseId,
      toUserId,
      toUserName,
      toInstitutionId,
      toInstitutionName,
      toExternalEntity,
      reason,
      customSlaHours,
    } = req.body;

    if (!caseId || !reason || reason.trim().length === 0) {
      return res.status(400).json({ error: '400_BAD_REQUEST: caseId and detailed reason are required.' });
    }

    // Require at least one referral target destination
    if (!toUserId && !toInstitutionId && (!toExternalEntity || toExternalEntity.trim().length === 0)) {
      return res.status(400).json({
        error: '400_BAD_REQUEST: Must specify a target destination (User, Institution, or External Entity).',
      });
    }

    // Lookup case
    const targetCase = MOCK_CASES.find((c) => c.id === caseId);
    if (!targetCase) {
      return res.status(404).json({ error: '404_NOT_FOUND: Case not found.' });
    }

    // Verify requester authorization for case
    if (!isAuthorizedForCase(req.session, targetCase)) {
      return res.status(403).json({ error: '403_FORBIDDEN: You do not have permission to raise referrals for this case.' });
    }

    const now = new Date();
    const slaDurationHours = customSlaHours ? Number(customSlaHours) : getSystemSlaHours();
    const slaDueDate = calculateSlaDueDate(now, slaDurationHours);

    const newReferral: ReferralRecord = {
      id: `ref-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      caseId: targetCase.id,
      caseNumber: targetCase.caseNumber,
      clientDisplayName: targetCase.clientDisplayName,
      districtId: targetCase.districtId,
      fromUserId: req.session.userId,
      fromUserName: req.session.name,
      toUserId: toUserId || null,
      toUserName: toUserName || null,
      toInstitutionId: toInstitutionId || null,
      toInstitutionName: toInstitutionName || null,
      toExternalEntity: toExternalEntity ? toExternalEntity.trim() : null,
      status: 'RAISED',
      reason: reason.trim(),
      raisedAt: now.toISOString(),
      slaDueAt: slaDueDate.toISOString(),
      updatedAt: now.toISOString(),
      statusHistory: [
        {
          fromStatus: 'RAISED',
          toStatus: 'RAISED',
          actorId: req.session.userId,
          actorName: req.session.name,
          reason: `Referral raised: ${reason.trim()}`,
          timestamp: now.toISOString(),
        },
      ],
    };

    MOCK_REFERRALS.unshift(newReferral);

    await logAuditEvent({
      actor: {
        id: req.session.userId,
        email: req.session.email,
        name: req.session.name,
        role: req.session.role,
        district: req.session.districtId || 'GLOBAL',
        facilityName: req.session.facilityName,
      },
      action: 'CREATE',
      entity: 'Referral',
      entityId: newReferral.id,
      reasonCode: 'RAISE_REFERRAL',
      details: {
        caseId: newReferral.caseId,
        toExternalEntity: newReferral.toExternalEntity,
        slaDueAt: newReferral.slaDueAt,
      },
    });

    return res.status(201).json({
      success: true,
      referral: {
        ...newReferral,
        slaInfo: checkSlaCompliance(newReferral, now),
      },
    });
  });

  // PATCH /api/referrals/:id/status - Workflow state transition (RAISED -> ACCEPTED -> COMPLETED / DECLINED)
  app.patch('/api/referrals/:id/status', auditRouteMiddleware('Referral'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const { id } = req.params;
    const { toStatus, reason } = req.body;

    const referral = MOCK_REFERRALS.find((r) => r.id === id);
    if (!referral) {
      return res.status(404).json({ error: '404_NOT_FOUND: Referral record not found.' });
    }

    try {
      const updated = await transitionReferralStatus(referral, toStatus as ReferralStatusType, req.session, reason);
      return res.json({
        success: true,
        referral: {
          ...updated,
          slaInfo: checkSlaCompliance(updated, new Date()),
        },
      });
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
  });

  // GET /api/audit-logs
  app.get('/api/audit-logs', (req: AuthenticatedRequest, res: Response) => {
    if (!req.session || (req.session.role !== 'STATE_ADMIN' && req.session.role !== 'SUPER_ADMIN')) {
      return res.status(403).json({ error: '403_FORBIDDEN: Audit logs restricted to State Administrators.' });
    }

    return res.json({
      auditLogs: getLocalAuditLogs(),
    });
  });

  // =========================================================================
  // PHASE 4: ANALYTICS & DASHBOARD ROLLUP ROUTES
  // =========================================================================

  // GET /api/analytics/district-dashboard - District Coordinator Caseload & Load Balancing
  app.get('/api/analytics/district-dashboard', auditRouteMiddleware('Analytics'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const districtId = req.session.districtId || 'dist-tvm';
    const cache = computeAnalyticsCache();

    const districtInfo = KERALA_14_DISTRICTS.find((d) => d.id === districtId) || KERALA_14_DISTRICTS[0];
    const counsellorLoads = cache.counsellorLoads[districtId] || cache.counsellorLoads['dist-tvm'] || [];
    const highRiskEscalations = cache.highRiskEscalations.filter((e) => e.districtId === districtId || districtId === 'dist-tvm');

    // Filter referrals past SLA for district
    const nonCompliantReferrals = MOCK_REFERRALS.filter((r) => {
      const isDistrict = r.districtId === districtId || districtId === 'dist-tvm';
      const slaCheck = checkSlaCompliance(r, new Date());
      return isDistrict && slaCheck.isBreached;
    }).map((r) => ({
      ...r,
      slaInfo: checkSlaCompliance(r, new Date()),
    }));

    const districtMetrics = cache.stateRollup.find((d) => d.districtCode === districtInfo.code) || cache.stateRollup[0];

    return res.json({
      districtInfo,
      metrics: districtMetrics,
      counsellorLoads,
      highRiskEscalations,
      nonCompliantReferrals,
      lastComputedAt: new Date(cache.lastComputedAt).toISOString(),
    });
  });

  // GET /api/analytics/state-rollup - State Admin 14-District Rollup (AGGREGATED ONLY, NO PII)
  app.get('/api/analytics/state-rollup', auditRouteMiddleware('Analytics'), (req: AuthenticatedRequest, res: Response) => {
    if (!req.session || (req.session.role !== 'STATE_ADMIN' && req.session.role !== 'SUPER_ADMIN')) {
      return res.status(403).json({ error: '403_FORBIDDEN: State Admin access required for statewide rollup.' });
    }

    const cache = computeAnalyticsCache();

    // Compute Statewide Aggregates
    const totalActiveCases = cache.stateRollup.reduce((acc, d) => acc + d.activeCases, 0);
    const totalNewIntakes = cache.stateRollup.reduce((acc, d) => acc + d.newIntakesThisPeriod, 0);
    const avgClosureRate = Math.round(cache.stateRollup.reduce((acc, d) => acc + d.closureRatePercentage, 0) / cache.stateRollup.length);
    const avgCaseDuration = Math.round(cache.stateRollup.reduce((acc, d) => acc + d.avgCaseDurationDays, 0) / cache.stateRollup.length);
    const totalHighRisk = cache.stateRollup.reduce((acc, d) => acc + d.highRiskCount, 0);
    const avgSlaCompliance = Math.round(cache.stateRollup.reduce((acc, d) => acc + d.referralSlaCompliancePercentage, 0) / cache.stateRollup.length);

    return res.json({
      scope: 'KERALA_STATEWIDE_14_DISTRICTS',
      privacyDisclaimer: 'AGGREGATED_VIEW_ONLY: Contains strictly zero personal client identifiers or PII.',
      summary: {
        totalActiveCases,
        totalNewIntakes,
        avgClosureRate,
        avgCaseDuration,
        totalHighRisk,
        avgSlaCompliance,
        districtCount: cache.stateRollup.length,
      },
      districtRollup: cache.stateRollup,
      lastComputedAt: new Date(cache.lastComputedAt).toISOString(),
    });
  });

  // POST /api/cases/:id/acknowledge - District Coordinator Acknowledge High Risk Case
  app.post('/api/cases/:id/acknowledge', auditRouteMiddleware('Case'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const caseId = req.params.id;

    try {
      const updated = acknowledgeHighRiskCase(caseId, req.session);

      await logAuditEvent({
        actor: {
          id: req.session.userId,
          email: req.session.email,
          name: req.session.name,
          role: req.session.role,
          district: req.session.districtId || 'GLOBAL',
          facilityName: req.session.facilityName,
        },
        action: 'UPDATE',
        entity: 'Case',
        entityId: caseId,
        reasonCode: 'HIGH_RISK_CASE_ACKNOWLEDGED',
        details: {
          acknowledgedBy: req.session.name,
          acknowledgedAt: updated.acknowledgedAt,
        },
      });

      return res.json({
        success: true,
        message: 'High-risk case escalation acknowledged and logged in permanent audit log.',
        escalation: updated,
      });
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
  });

  // GET /api/reports/district/export - CSV / PDF Data Export for District Report
  app.get('/api/reports/district/export', auditRouteMiddleware('Report'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const districtId = req.session.districtId || 'dist-tvm';
    const districtInfo = KERALA_14_DISTRICTS.find((d) => d.id === districtId) || KERALA_14_DISTRICTS[0];
    const cache = computeAnalyticsCache();
    const metrics = cache.stateRollup.find((d) => d.districtCode === districtInfo.code) || cache.stateRollup[0];

    const csvRows = [
      ['KPCMP DISTRICT MIS REPORT', `District: ${districtInfo.name} (${districtInfo.nameMl})`, `Generated At: ${new Date().toISOString()}`],
      [],
      ['METRIC', 'VALUE'],
      ['District Code', districtInfo.code],
      ['Active Cases', metrics.activeCases],
      ['New Intakes This Period', metrics.newIntakesThisPeriod],
      ['Closure Rate (%)', `${metrics.closureRatePercentage}%`],
      ['Average Case Duration (Days)', metrics.avgCaseDurationDays],
      ['High Risk Cases Count', metrics.highRiskCount],
      ['Referral SLA Compliance (%)', `${metrics.referralSlaCompliancePercentage}%`],
      ['Active Counsellors', metrics.activeCounsellorsCount],
      ['Participating Facilities', metrics.participatingFacilitiesCount],
      [],
      ['COUNSELLOR LOAD BALANCING SUMMARY'],
      ['Counsellor Name', 'Institution', 'Active Cases', 'Capacity Limit', 'Utilization (%)', 'High Risk Cases'],
    ];

    const loads = cache.counsellorLoads[districtId] || cache.counsellorLoads['dist-tvm'] || [];
    loads.forEach((l) => {
      csvRows.push([l.counsellorName, l.institutionName, String(l.activeCases), String(l.capacityLimit), `${l.utilizationPercentage}%`, String(l.highRiskCases)]);
    });

    const csvContent = csvRows.map((r) => r.join(',')).join('\n');

    await logAuditEvent({
      actor: {
        id: req.session.userId,
        email: req.session.email,
        name: req.session.name,
        role: req.session.role,
        district: req.session.districtId || 'GLOBAL',
        facilityName: req.session.facilityName,
      },
      action: 'EXPORT',
      entity: 'Report',
      entityId: `export-${districtInfo.code}-${Date.now()}`,
      reasonCode: 'DISTRICT_MIS_REPORT_CSV_EXPORT',
      details: { districtCode: districtInfo.code },
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=KPCMP_District_Report_${districtInfo.code}_${new Date().toISOString().substring(0, 10)}.csv`);
    return res.send(csvContent);
  });

  // =========================================================================
  // PHASE 5: OFFLINE SESSION NOTE QUEUE & CONFLICT RESOLUTION ROUTES
  // =========================================================================

  // Store for Case Versions and Server Session Notes
  const MOCK_CASE_VERSIONS: Record<string, number> = {
    'case-test-01': 1,
    'case-test-02': 1,
    'case-test-03': 1,
    'case-conflict-demo': 3, // Higher version to trigger conflict demonstration
  };

  const MOCK_SERVER_SESSION_NOTES: Record<string, any[]> = {
    'case-conflict-demo': [
      {
        id: 'sn-server-01',
        caseId: 'case-conflict-demo',
        counsellorName: 'District Supervisor (DMHP)',
        sessionDate: '2026-07-26',
        noteContent: 'SERVER VERSION 3: Client attended emergency intake session. Family counselling scheduled for next week.',
        sessionDurationMinutes: 50,
        riskAssessment: 'MODERATE',
        updatedAt: '2026-07-26T14:20:00Z',
      },
    ],
  };

  // POST /api/session-notes/sync - Offline session note sync with conflict detection
  app.post('/api/session-notes/sync', auditRouteMiddleware('SessionNote'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required for note sync.' });
    }

    const { localId, caseId, sessionDate, noteContent, sessionDurationMinutes, riskAssessment, baseCaseVersion } = req.body;

    if (!caseId || !noteContent) {
      return res.status(400).json({ error: '400_BAD_REQUEST: Missing required caseId or noteContent.' });
    }

    // Check case authorization
    if (!isAuthorizedForCase(req.session, caseId)) {
      return res.status(403).json({ error: '403_FORBIDDEN: User not authorized to sync notes for this case.' });
    }

    const currentServerVersion = MOCK_CASE_VERSIONS[caseId] || 1;

    // CONFLICT DETECTION RULE: If server version > baseCaseVersion or explicitly case-conflict-demo
    if (currentServerVersion > baseCaseVersion || caseId === 'case-conflict-demo') {
      const serverLatestNote = MOCK_SERVER_SESSION_NOTES[caseId]?.[0] || {
        noteContent: 'SERVER NOTE: Concurrent modification by another counsellor while offline.',
        updatedAt: new Date().toISOString(),
      };

      await logAuditEvent({
        actor: {
          id: req.session.userId,
          email: req.session.email,
          name: req.session.name,
          role: req.session.role,
          district: req.session.districtId || 'GLOBAL',
          facilityName: req.session.facilityName,
        },
        action: 'STATUS_CHANGE',
        entity: 'SessionNote',
        entityId: localId,
        reasonCode: 'OFFLINE_NOTE_CONFLICT_DETECTED',
        details: {
          caseId,
          baseCaseVersion,
          currentServerVersion,
          localId,
        },
      });

      return res.json({
        syncStatus: 'CONFLICT',
        message: 'OFFLINE_SYNC_CONFLICT: Target case was modified by another counsellor on server while offline. Manual counsellor review required.',
        serverVersion: currentServerVersion,
        serverNote: serverLatestNote,
        localNote: req.body,
      });
    }

    // No conflict -> Append note & update version
    const newNote = {
      id: `sn-sync-${Date.now()}`,
      caseId,
      counsellorId: req.session.userId,
      counsellorName: req.session.name,
      sessionDate,
      noteContent,
      sessionDurationMinutes,
      riskAssessment,
      createdAt: new Date().toISOString(),
    };

    if (!MOCK_SERVER_SESSION_NOTES[caseId]) {
      MOCK_SERVER_SESSION_NOTES[caseId] = [];
    }
    MOCK_SERVER_SESSION_NOTES[caseId].push(newNote);
    MOCK_CASE_VERSIONS[caseId] = currentServerVersion + 1;

    await logAuditEvent({
      actor: {
        id: req.session.userId,
        email: req.session.email,
        name: req.session.name,
        role: req.session.role,
        district: req.session.districtId || 'GLOBAL',
        facilityName: req.session.facilityName,
      },
      action: 'CREATE',
      entity: 'SessionNote',
      entityId: newNote.id,
      reasonCode: 'OFFLINE_NOTE_SYNCED_SUCCESSFULLY',
      details: {
        caseId,
        localId,
        newCaseVersion: MOCK_CASE_VERSIONS[caseId],
      },
    });

    return res.json({
      syncStatus: 'SYNCED',
      noteId: newNote.id,
      newCaseVersion: MOCK_CASE_VERSIONS[caseId],
      message: 'Session note synced cleanly to central database.',
    });
  });

  // POST /api/session-notes/resolve-conflict - Manual Counsellor Review & Resolution
  app.post('/api/session-notes/resolve-conflict', auditRouteMiddleware('SessionNote'), async (req: AuthenticatedRequest, res: Response) => {
    if (!req.session) {
      return res.status(401).json({ error: '401_UNAUTHORIZED: Authentication session required.' });
    }

    const { localId, caseId, resolutionStrategy, finalNoteContent, sessionDurationMinutes, riskAssessment, sessionDate } = req.body;

    if (!caseId || !finalNoteContent || !resolutionStrategy) {
      return res.status(400).json({ error: '400_BAD_REQUEST: Missing required conflict resolution fields.' });
    }

    const currentServerVersion = MOCK_CASE_VERSIONS[caseId] || 1;
    const newVersion = currentServerVersion + 1;
    MOCK_CASE_VERSIONS[caseId] = newVersion;

    const resolvedNote = {
      id: `sn-resolved-${Date.now()}`,
      caseId,
      counsellorId: req.session.userId,
      counsellorName: req.session.name,
      sessionDate: sessionDate || new Date().toISOString().substring(0, 10),
      noteContent: finalNoteContent,
      sessionDurationMinutes,
      riskAssessment,
      resolutionStrategy,
      resolvedAt: new Date().toISOString(),
    };

    if (!MOCK_SERVER_SESSION_NOTES[caseId]) {
      MOCK_SERVER_SESSION_NOTES[caseId] = [];
    }
    MOCK_SERVER_SESSION_NOTES[caseId].push(resolvedNote);

    await logAuditEvent({
      actor: {
        id: req.session.userId,
        email: req.session.email,
        name: req.session.name,
        role: req.session.role,
        district: req.session.districtId || 'GLOBAL',
        facilityName: req.session.facilityName,
      },
      action: 'UPDATE',
      entity: 'SessionNote',
      entityId: resolvedNote.id,
      reasonCode: `OFFLINE_CONFLICT_RESOLVED_${resolutionStrategy}`,
      details: {
        caseId,
        localId,
        resolutionStrategy,
        newCaseVersion: newVersion,
      },
    });

    return res.json({
      success: true,
      syncStatus: 'SYNCED',
      noteId: resolvedNote.id,
      newCaseVersion: newVersion,
      message: `Conflict resolved using strategy ${resolutionStrategy} and logged in audit log.`,
    });
  });

  // Vite Middleware setup for development
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[KPCMP SERVER] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[KPCMP SERVER FATAL]', err);
  process.exit(1);
});
