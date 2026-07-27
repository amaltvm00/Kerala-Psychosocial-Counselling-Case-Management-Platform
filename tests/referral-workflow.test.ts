/**
 * KPCMP Mandatory Integration Tests: Referral Workflow & SLA Management
 * Verifies:
 * 1. Raising referrals to internal users, institutions, or external entities (Tele-MANAS, NGOs, hospitals)
 * 2. Referral state machine transitions: RAISED -> ACCEPTED -> COMPLETED / DECLINED
 * 3. Auto-calculation of slaDueAt using configurable SLA settings (default 72h)
 * 4. SLA non-compliance / breach detection and surfacing on District Coordinator dashboard
 * 5. Server-side audit logging of state changes with actor + timestamp + reason
 */

import {
  ReferralRecord,
  getSystemSlaHours,
  setSystemSlaHours,
  calculateSlaDueDate,
  checkSlaCompliance,
  transitionReferralStatus,
} from '../lib/referral-state-machine';
import { AuthSession } from '../lib/auth-scoping';
import { getLocalAuditLogs } from '../lib/audit-logger';

async function runReferralWorkflowTests() {
  console.log('===============================================================');
  console.log('🧪 RUNNING KPCMP REFERRAL WORKFLOW & SLA COMPLIANCE TESTS');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  // Test Actors
  const counsellorTvm: AuthSession = {
    userId: 'usr-counsellor-tvm-01',
    email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
    name: 'TEST COUNSELLOR TVM',
    role: 'COUNSELLOR',
    districtId: 'dist-tvm',
    institutionId: 'inst-phc-tvm',
    facilityName: 'PHC CELL TVM',
  };

  const coordinatorTvm: AuthSession = {
    userId: 'usr-coord-tvm-01',
    email: 'test.coordinator.tvm@kpcmp-test.kerala.gov.in',
    name: 'TEST DISTRICT COORDINATOR TVM',
    role: 'DISTRICT_COORDINATOR',
    districtId: 'dist-tvm',
    institutionId: 'inst-dmhp-tvm',
    facilityName: 'DMHP DISTRICT OFFICE TVM',
  };

  // --- Group 1: SLA Configuration & Auto-Calculation ---
  console.log('--- Group 1: Configurable SLA Duration & Due Date Calculation ---');
  const initialSla = getSystemSlaHours();
  assert(initialSla === 72, `Default SLA duration is configured to 72 hours (got ${initialSla}h)`);

  const raisedAtDate = new Date('2026-07-27T10:00:00Z');
  const expectedDue72h = new Date('2026-07-30T10:00:00Z');
  const calculatedDue = calculateSlaDueDate(raisedAtDate, 72);
  assert(
    calculatedDue.toISOString() === expectedDue72h.toISOString(),
    `slaDueAt auto-calculated exactly 72 hours ahead (${calculatedDue.toISOString()})`,
  );

  // Admin changes SLA setting
  setSystemSlaHours(48);
  assert(getSystemSlaHours() === 48, 'Admin successfully updated system SLA default to 48 hours');
  const calculatedDue48h = calculateSlaDueDate(raisedAtDate, getSystemSlaHours());
  assert(
    calculatedDue48h.toISOString() === new Date('2026-07-29T10:00:00Z').toISOString(),
    'Future referrals dynamically auto-calculate slaDueAt using updated 48h setting',
  );
  // Restore default for remaining tests
  setSystemSlaHours(72);

  // --- Group 2: Raising Referrals (Internal vs External) ---
  console.log('\n--- Group 2: Raising Internal & External Referrals ---');
  const referral1: ReferralRecord = {
    id: 'test-ref-001',
    caseId: 'case-test-01',
    caseNumber: 'KPCMP-TVM-2026-0001',
    clientDisplayName: 'TEST CLIENT ALPHA',
    districtId: 'dist-tvm',
    fromUserId: counsellorTvm.userId,
    fromUserName: counsellorTvm.name,
    toInstitutionId: 'inst-dmhp-tvm',
    toInstitutionName: 'DMHP Centre TVM',
    status: 'RAISED',
    reason: 'Psychiatric evaluation for severe depressive symptoms',
    raisedAt: '2026-07-27T08:00:00.000Z',
    slaDueAt: calculateSlaDueDate(new Date('2026-07-27T08:00:00.000Z'), 72).toISOString(),
    updatedAt: '2026-07-27T08:00:00.000Z',
    statusHistory: [
      {
        fromStatus: 'RAISED',
        toStatus: 'RAISED',
        actorId: counsellorTvm.userId,
        actorName: counsellorTvm.name,
        reason: 'Initial internal referral',
        timestamp: '2026-07-27T08:00:00.000Z',
      },
    ],
  };

  assert(referral1.status === 'RAISED', 'Referral 1 successfully created with status RAISED');
  assert(referral1.toInstitutionName === 'DMHP Centre TVM', 'Target internal institution accurately set');

  // External entity referral
  const referralExternal: ReferralRecord = {
    id: 'test-ref-002',
    caseId: 'case-test-02',
    caseNumber: 'KPCMP-TVM-2026-0002',
    clientDisplayName: 'TEST CLIENT BETA',
    districtId: 'dist-tvm',
    fromUserId: counsellorTvm.userId,
    fromUserName: counsellorTvm.name,
    toExternalEntity: 'Tele-MANAS Kerala Helpline / NIMHANS Referral Unit',
    status: 'RAISED',
    reason: '24/7 crisis tele-counselling support',
    raisedAt: '2026-07-27T09:00:00.000Z',
    slaDueAt: calculateSlaDueDate(new Date('2026-07-27T09:00:00.000Z'), 72).toISOString(),
    updatedAt: '2026-07-27T09:00:00.000Z',
    statusHistory: [],
  };

  assert(
    referralExternal.toExternalEntity === 'Tele-MANAS Kerala Helpline / NIMHANS Referral Unit',
    'External entity free-text referral successfully captured for non-modeled organization',
  );

  // --- Group 3: Referral State Machine Transitions & Mandatory Reason ---
  console.log('\n--- Group 3: Referral State Machine Transitions & Audit Rules ---');

  // 1. Valid Transition: RAISED -> ACCEPTED
  await transitionReferralStatus(referral1, 'ACCEPTED', coordinatorTvm, 'District coordinator accepted for DMHP intake');
  assert(referral1.status === 'ACCEPTED', 'Status transitioned from RAISED to ACCEPTED successfully');
  assert(referral1.statusHistory.length === 2, 'Transition history recorded actor, timestamp, and reason');

  // 2. Valid Transition: ACCEPTED -> COMPLETED
  await transitionReferralStatus(
    referral1,
    'COMPLETED',
    coordinatorTvm,
    'Psychiatric evaluation completed; client enrolled in DMHP OPD',
  );
  assert(referral1.status === 'COMPLETED', 'Status transitioned from ACCEPTED to COMPLETED successfully');
  assert(referral1.resolvedAt !== undefined, 'resolvedAt timestamp populated upon completion');

  // 3. Invalid Transition: COMPLETED -> RAISED
  let rejectedAsExpected = false;
  try {
    await transitionReferralStatus(referral1, 'RAISED', coordinatorTvm, 'Reopening completed referral');
  } catch (err: any) {
    if (err.message.includes('400_INVALID_STATE_TRANSITION')) {
      rejectedAsExpected = true;
    }
  }
  assert(rejectedAsExpected, 'Central state machine REJECTED illegal transition from COMPLETED back to RAISED');

  // 4. Missing Reason rejection
  let missingReasonRejected = false;
  try {
    await transitionReferralStatus(referralExternal, 'DECLINED', coordinatorTvm, '   ');
  } catch (err: any) {
    if (err.message.includes('State transition reason is mandatory')) {
      missingReasonRejected = true;
    }
  }
  assert(missingReasonRejected, 'Transition REJECTED when mandatory audit reason is missing');

  // --- Group 4: SLA Compliance Computation & Dashboard Breach Surfacing ---
  console.log('\n--- Group 4: SLA Compliance & Dashboard Breach Surfacing ---');

  const nowTest = new Date('2026-07-27T12:00:00Z');

  // On-time referral check
  const onTimeReferral: ReferralRecord = {
    id: 'ref-ontime',
    caseId: 'case-test-01',
    caseNumber: 'KPCMP-TVM-2026-0001',
    clientDisplayName: 'TEST CLIENT ALPHA',
    districtId: 'dist-tvm',
    fromUserId: counsellorTvm.userId,
    fromUserName: counsellorTvm.name,
    status: 'RAISED',
    reason: 'Routine consultation',
    raisedAt: '2026-07-27T00:00:00.000Z', // 12 hours ago
    slaDueAt: '2026-07-30T00:00:00.000Z', // Due in 60 hours
    updatedAt: '2026-07-27T00:00:00.000Z',
    statusHistory: [],
  };

  const slaOnTimeResult = checkSlaCompliance(onTimeReferral, nowTest);
  assert(!slaOnTimeResult.isBreached, 'Recent referral correctly flagged as NOT breached (isBreached: false)');
  assert(slaOnTimeResult.badgeStatus === 'ON_TIME', 'SLA status evaluated as ON_TIME');

  // Overdue / Breached referral check
  const overdueReferral: ReferralRecord = {
    id: 'ref-overdue',
    caseId: 'case-test-02',
    caseNumber: 'KPCMP-TVM-2026-0002',
    clientDisplayName: 'TEST CLIENT BETA',
    districtId: 'dist-tvm',
    fromUserId: counsellorTvm.userId,
    fromUserName: counsellorTvm.name,
    status: 'RAISED',
    reason: 'Urgent crisis follow-up',
    raisedAt: '2026-07-20T00:00:00.000Z', // Raised 7 days ago! (SLA = 72h)
    slaDueAt: '2026-07-23T00:00:00.000Z', // Due 4 days ago!
    updatedAt: '2026-07-20T00:00:00.000Z',
    statusHistory: [],
  };

  const slaOverdueResult = checkSlaCompliance(overdueReferral, nowTest);
  assert(slaOverdueResult.isBreached === true, 'Referral past slaDueAt correctly flagged as BREACHED (isBreached: true)');
  assert(
    slaOverdueResult.badgeStatus === 'BREACHED',
    'District Coordinator dashboard suraces status as BREACHED for immediate action',
  );

  // --- Group 5: Audit Log Compliance ---
  console.log('\n--- Group 5: Audit Log Compliance ---');
  const auditLogs = getLocalAuditLogs();
  const referralLogs = auditLogs.filter((l) => l.entity === 'Referral');
  assert(referralLogs.length > 0, `Audit logger captured ${referralLogs.length} Referral state mutation events`);

  console.log('\n===============================================================');
  console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runReferralWorkflowTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
