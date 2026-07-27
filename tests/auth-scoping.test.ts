/**
 * KPCMP Mandatory Authorization & RBAC Scoping Test Suite
 * Validates Rule #1 (Server-side RBAC scoping), Rule #2 (Audit logging),
 * and State Admin mandatory reasonCode drilldown requirement.
 */

import {
  AuthSession,
  getScopedCaseQuery,
  getIdentifiableStateAdminCaseQuery,
  isAuthorizedForCase,
  validateUserActive,
  canCoordinatorReassignCase,
} from '../lib/auth-scoping';
import { otpService } from '../lib/otp-service';
import { getLocalAuditLogs } from '../lib/audit-logger';
import { RateLimiter } from '../lib/rate-limiter';
import { FieldEncryption } from '../lib/encryption-stub';


// Mock Sessions for 4 RBAC Roles & 2 Districts
const counsellorTvm: AuthSession = {
  userId: 'usr-counsellor-tvm-01',
  email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
  name: 'Test Counsellor TVM',
  role: 'COUNSELLOR',
  districtId: 'dist-tvm',
  institutionId: 'inst-phc-tvm',
  facilityName: 'TEST PHC TVM-01',
};

const counsellorEkm: AuthSession = {
  userId: 'usr-counsellor-ekm-02',
  email: 'test.counsellor.ekm@kpcmp-test.kerala.gov.in',
  name: 'Test Counsellor EKM',
  role: 'COUNSELLOR',
  districtId: 'dist-ekm',
  institutionId: 'inst-phc-ekm',
  facilityName: 'TEST PHC EKM-01',
};

const coordinatorTvm: AuthSession = {
  userId: 'usr-coord-tvm-01',
  email: 'test.coord.tvm@kpcmp-test.kerala.gov.in',
  name: 'Test District Coordinator TVM',
  role: 'DISTRICT_COORDINATOR',
  districtId: 'dist-tvm',
  institutionId: 'inst-dmhp-tvm',
  facilityName: 'DMHP TVM',
};

const stateAdmin: AuthSession = {
  userId: 'usr-stateadmin-01',
  email: 'test.stateadmin@kpcmp-test.kerala.gov.in',
  name: 'Test State Admin',
  role: 'STATE_ADMIN',
  districtId: null,
  institutionId: null,
  facilityName: 'State Health Cell',
};

const superAdmin: AuthSession = {
  userId: 'usr-superadmin-01',
  email: 'test.superadmin@kpcmp-test.kerala.gov.in',
  name: 'Test Super Admin',
  role: 'SUPER_ADMIN',
  districtId: null,
  institutionId: null,
};

// Mock Case Records in DB
const caseTvmCounsellor1 = {
  id: 'case-tvm-01',
  districtId: 'dist-tvm',
  assignedCounsellorId: 'usr-counsellor-tvm-01',
};

const caseTvmOtherCounsellor = {
  id: 'case-tvm-02',
  districtId: 'dist-tvm',
  assignedCounsellorId: 'usr-counsellor-tvm-99', // Different counsellor in TVM
};

const caseEkm = {
  id: 'case-ekm-01',
  districtId: 'dist-ekm',
  assignedCounsellorId: 'usr-counsellor-ekm-02',
};

async function runAuthorizationTests() {
  console.log('\n===============================================================');
  console.log('🧪 RUNNING KPCMP MANDATORY AUTHORIZATION & RBAC SCOPING TESTS');
  console.log('===============================================================\n');

  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, testName: string, failureMsg?: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${testName}`);
      passedTests++;
    } else {
      console.error(`  ❌ [FAIL] ${testName} - ${failureMsg}`);
      failedTests++;
    }
  }

  // -------------------------------------------------------------
  // TEST 1: COUNSELLOR Cross-District Isolation
  // -------------------------------------------------------------
  console.log('--- Group 1: Counsellor RBAC & District Isolation ---');
  const queryTvm = getScopedCaseQuery(counsellorTvm);
  assert(
    queryTvm.assignedCounsellorId === counsellorTvm.userId && queryTvm.districtId === 'dist-tvm',
    'COUNSELLOR query automatically scoped to assignedCounsellorId and districtId',
  );

  const canAccessTvmCase = isAuthorizedForCase(counsellorTvm, caseTvmCounsellor1);
  assert(canAccessTvmCase === true, 'COUNSELLOR can access their own assigned case in TVM');

  const canAccessCrossDistrictCase = isAuthorizedForCase(counsellorTvm, caseEkm);
  assert(
    canAccessCrossDistrictCase === false,
    'COUNSELLOR from TVM is REJECTED when querying District EKM case',
  );

  const canAccessEkmCase = isAuthorizedForCase(counsellorEkm, caseEkm);
  assert(
    canAccessEkmCase === true,
    'COUNSELLOR from EKM can access their own assigned case in EKM',
  );

  const superAdminAccess = isAuthorizedForCase(superAdmin, caseTvmCounsellor1);
  assert(
    superAdminAccess === true,
    'SUPER_ADMIN is granted state-wide access to cases',
  );

  const canAccessOtherCounsellorCase = isAuthorizedForCase(counsellorTvm, caseTvmOtherCounsellor);
  assert(
    canAccessOtherCounsellorCase === false,
    'COUNSELLOR from TVM is REJECTED when querying another counsellor case in same district',
  );

  // -------------------------------------------------------------
  // TEST 2: DISTRICT COORDINATOR District Scoping
  // -------------------------------------------------------------
  console.log('\n--- Group 2: District Coordinator Scope ---');
  const queryCoord = getScopedCaseQuery(coordinatorTvm);
  assert(
    queryCoord.districtId === 'dist-tvm' && queryCoord.assignedCounsellorId === undefined,
    'DISTRICT_COORDINATOR query scoped to all cases in TVM district',
  );

  assert(
    isAuthorizedForCase(coordinatorTvm, caseTvmCounsellor1) === true &&
      isAuthorizedForCase(coordinatorTvm, caseTvmOtherCounsellor) === true,
    'DISTRICT_COORDINATOR can access all cases within assigned district TVM',
  );

  assert(
    isAuthorizedForCase(coordinatorTvm, caseEkm) === false,
    'DISTRICT_COORDINATOR from TVM is REJECTED when querying District EKM case',
  );

  // -------------------------------------------------------------
  // TEST 3: STATE_ADMIN Mandatory reasonCode Requirement
  // -------------------------------------------------------------
  console.log('\n--- Group 3: State Admin Mandatory reasonCode Drilldown ---');

  let rawStateAdminRejected = false;
  try {
    getScopedCaseQuery(stateAdmin);
  } catch (e: any) {
    if (e.message.includes('403_FORBIDDEN_STATE_ADMIN_DRILLDOWN_REQUIRED')) {
      rawStateAdminRejected = true;
    }
  }
  assert(
    rawStateAdminRejected === true,
    'STATE_ADMIN raw un-audited query REJECTED with mandatory drilldown error',
  );

  let stateAdminDrilldownSuccess = false;
  try {
    const drilldownQuery = await getIdentifiableStateAdminCaseQuery(
      stateAdmin,
      'SUPERVISORY_CASE_REVIEW_DMHP_AUDIT',
      { id: 'case-tvm-01' },
    );
    if (drilldownQuery.id === 'case-tvm-01') {
      stateAdminDrilldownSuccess = true;
    }
  } catch (_e) {
    stateAdminDrilldownSuccess = false;
  }
  assert(
    stateAdminDrilldownSuccess === true,
    'STATE_ADMIN drilldown ALLOWED when explicit reasonCode provided',
  );

  let stateAdminMissingReasonRejected = false;
  try {
    await getIdentifiableStateAdminCaseQuery(stateAdmin, '', { id: 'case-tvm-01' });
  } catch (e: any) {
    if (e.message.includes('400_BAD_REQUEST')) {
      stateAdminMissingReasonRejected = true;
    }
  }
  assert(
    stateAdminMissingReasonRejected === true,
    'STATE_ADMIN drilldown REJECTED when reasonCode is empty string',
  );

  // -------------------------------------------------------------
  // TEST 4: OTP 2FA Authentication Service
  // -------------------------------------------------------------
  console.log('\n--- Group 4: Credentials + 2FA OTP Service ---');
  const otpGen = await otpService.generateAndSendOtp(
    'usr-counsellor-tvm-01',
    'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
    '9876543210',
  );

  assert(
    typeof otpGen.preAuthToken === 'string' && otpGen.preAuthToken.length > 20,
    'OTP Service generates valid preAuthToken for 2FA session',
  );

  const invalidOtpRes = otpService.verifyOtp(otpGen.preAuthToken, '000000');
  assert(invalidOtpRes.success === false, 'OTP Service REJECTS incorrect 6-digit OTP code');

  // -------------------------------------------------------------
  // TEST 5: Audit Log Integrity & PII Sanitization
  // -------------------------------------------------------------
  console.log('\n--- Group 5: Audit Log Interceptor & PII Sanitization ---');
  const auditLogs = getLocalAuditLogs();
  const stateAdminAuditLog = auditLogs.find((l) => l.reasonCode === 'SUPERVISORY_CASE_REVIEW_DMHP_AUDIT');

  assert(
    stateAdminAuditLog !== undefined && stateAdminAuditLog.actorEmail === stateAdmin.email,
    'Audit Log successfully recorded State Admin drilldown event with reasonCode',
  );

  // -------------------------------------------------------------
  // TEST 6: Deactivated User Account Handling
  // -------------------------------------------------------------
  console.log('\n--- Group 6: Deactivated User Account Handling ---');
  let deactivatedUserRejected = false;
  try {
    validateUserActive({ status: 'DEACTIVATED', isActive: false, email: 'test.deactivated@kpcmp-test.kerala.gov.in' });
  } catch (e: any) {
    if (e.message.includes('403_FORBIDDEN_USER_DEACTIVATED')) {
      deactivatedUserRejected = true;
    }
  }
  assert(deactivatedUserRejected === true, 'validateUserActive REJECTS deactivated user account');

  // -------------------------------------------------------------
  // TEST 7: District Coordinator Case Reassignment Boundaries
  // -------------------------------------------------------------
  console.log('\n--- Group 7: District Coordinator Reassignment Boundaries ---');
  let validReassignment = false;
  try {
    validReassignment = canCoordinatorReassignCase(
      coordinatorTvm,
      { districtId: 'dist-tvm' },
      { districtId: 'dist-tvm' }
    );
  } catch (_e) {
    validReassignment = false;
  }
  assert(validReassignment === true, 'Coordinator ALLOWED to reassign case within own district (TVM -> TVM)');

  let crossDistrictCaseReassignRejected = false;
  try {
    canCoordinatorReassignCase(
      coordinatorTvm,
      { districtId: 'dist-ekm' }, // Case belongs to Ernakulam
      { districtId: 'dist-tvm' }
    );
  } catch (e: any) {
    if (e.message.includes('403_FORBIDDEN_DISTRICT_MISMATCH')) {
      crossDistrictCaseReassignRejected = true;
    }
  }
  assert(crossDistrictCaseReassignRejected === true, 'Coordinator REJECTED when trying to reassign case belonging to another district');

  let crossDistrictCounsellorAssignRejected = false;
  try {
    canCoordinatorReassignCase(
      coordinatorTvm,
      { districtId: 'dist-tvm' },
      { districtId: 'dist-ekm' } // Counsellor belongs to Ernakulam
    );
  } catch (e: any) {
    if (e.message.includes('403_FORBIDDEN_DISTRICT_MISMATCH')) {
      crossDistrictCounsellorAssignRejected = true;
    }
  }
  assert(crossDistrictCounsellorAssignRejected === true, 'Coordinator REJECTED when trying to assign counsellor from another district');

  // -------------------------------------------------------------
  // TEST 8: Auth Endpoints Rate Limiting
  // -------------------------------------------------------------
  console.log('\n--- Group 8: Auth Endpoints Rate Limiting ---');
  const rateLimiter = new RateLimiter(60000, 5); // 5 hits per minute
  const testIp = '192.168.1.100';

  let allowedHits = 0;
  for (let i = 0; i < 5; i++) {
    const res = rateLimiter.check(testIp);
    if (res.allowed) allowedHits++;
  }
  assert(allowedHits === 5, 'Rate limiter ALLOWS up to max limit (5 hits)');

  const excessCheck = rateLimiter.check(testIp);
  assert(excessCheck.allowed === false, 'Rate limiter REJECTS 6th hit with 429 rate limit error');

  // -------------------------------------------------------------
  // TEST 9: Field-Level AES-256-GCM Encryption & Decryption
  // -------------------------------------------------------------
  console.log('\n--- Group 9: Field-Level AES-256-GCM Encryption & Decryption ---');
  const samplePII = '+91 98765 43210 - Test Client TVM PHC Address';
  const encryptedField = FieldEncryption.encrypt(samplePII);

  assert(
    encryptedField.ciphertext.length > 0 && encryptedField.iv.length === 24 && encryptedField.tag.length === 32,
    'FieldEncryption encrypts text to AES-256-GCM ciphertext with 12-byte IV and 16-byte Tag'
  );

  const decryptedText = FieldEncryption.decrypt(encryptedField);
  assert(decryptedText === samplePII, 'FieldEncryption decrypts AES-256-GCM ciphertext back to exact original PII');


  console.log('\n===============================================================');
  console.log(`📊 TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('===============================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAuthorizationTests().catch((err) => {
  console.error('Fatal error in authorization tests:', err);
  process.exit(1);
});
