/**
 * KPCMP Seed Script (Phase 1 Data Model)
 * Generates initial database records for Kerala's 14 districts, institutions,
 * test user accounts across all 4 RBAC roles, and test client/case files.
 *
 * MANDATORY RULE #9: All seed/demo data MUST be obviously fake
 * (e.g., "TEST CLIENT ALPHA — DO NOT USE REAL NAMES").
 * NEVER generate realistic Indian names or real phone numbers for demo data.
 */

import pkg from '@prisma/client';
const {
  PrismaClient,
  InstitutionType,
  UserRole,
  UserStatus,
  Gender,
  ConsentStatus,
  ProgrammeType,
  CaseStatus,
  RiskLevel,
  ReferralStatus,
  AuditAction,
} = pkg;

const prisma = new PrismaClient();

// Kerala 14 Districts
const KERALA_DISTRICTS = [
  { code: 'TVM', name: 'Thiruvananthapuram' },
  { code: 'KLM', name: 'Kollam' },
  { code: 'PTA', name: 'Pathanamthitta' },
  { code: 'ALP', name: 'Alappuzha' },
  { code: 'KTM', name: 'Kottayam' },
  { code: 'IDK', name: 'Idukki' },
  { code: 'EKM', name: 'Ernakulam' },
  { code: 'TCR', name: 'Thrissur' },
  { code: 'PKD', name: 'Palakkad' },
  { code: 'MPM', name: 'Malappuram' },
  { code: 'KKD', name: 'Kozhikode' },
  { code: 'WYD', name: 'Wayanad' },
  { code: 'KNR', name: 'Kannur' },
  { code: 'KSD', name: 'Kasaragod' },
];

async function main() {
  console.log('🌱 Starting KPCMP Seed Process (Phase 1 Schema)...');

  // 1. Seed 14 Districts
  console.log('📍 Seeding 14 Districts of Kerala...');
  const districtMap = new Map<string, string>(); // code -> id

  for (const d of KERALA_DISTRICTS) {
    const district = await prisma.district.upsert({
      where: { code: d.code },
      update: { name: d.name },
      create: {
        code: d.code,
        name: d.name,
      },
    });
    districtMap.set(d.code, district.id);
  }
  console.log(`✅ Seeded ${districtMap.size} Kerala Districts.`);

  // 2. Seed 2-3 Fake Institutions per District
  console.log('🏥 Seeding Fake Institutions across all 14 Districts...');
  const institutionMap = new Map<string, string>(); // key -> id

  for (const d of KERALA_DISTRICTS) {
    const distId = districtMap.get(d.code)!;

    // DMHP District Centre
    const dmhp = await prisma.institution.upsert({
      where: { id: `inst-dmhp-${d.code.toLowerCase()}` },
      update: {},
      create: {
        id: `inst-dmhp-${d.code.toLowerCase()}`,
        name: `TEST DMHP CENTRE ${d.code} - DO NOT USE REAL NAMES`,
        type: InstitutionType.DMHP_CENTRE,
        districtId: distId,
      },
    });
    institutionMap.set(`DMHP_${d.code}`, dmhp.id);

    // PHC Facility
    const phc = await prisma.institution.upsert({
      where: { id: `inst-phc-${d.code.toLowerCase()}` },
      update: {},
      create: {
        id: `inst-phc-${d.code.toLowerCase()}`,
        name: `TEST PHC CELL ${d.code}-01 - DO NOT USE REAL NAMES`,
        type: InstitutionType.PHC,
        districtId: distId,
      },
    });
    institutionMap.set(`PHC_${d.code}`, phc.id);

    // School Counselling Cell
    const school = await prisma.institution.upsert({
      where: { id: `inst-school-${d.code.toLowerCase()}` },
      update: {},
      create: {
        id: `inst-school-${d.code.toLowerCase()}`,
        name: `TEST MODEL HIGHER SECONDARY SCHOOL CELL ${d.code} - DO NOT USE REAL NAMES`,
        type: InstitutionType.SCHOOL_CELL,
        districtId: distId,
      },
    });
    institutionMap.set(`SCHOOL_${d.code}`, school.id);
  }
  console.log('✅ Seeded 42+ Fake Institutions across Kerala.');

  // 3. Seed Fake Users across all 4 RBAC Roles
  console.log('👥 Seeding Fake Test Users across 4 RBAC Roles...');

  // State Admin
  const stateAdmin = await prisma.user.upsert({
    where: { email: 'test.stateadmin@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.stateadmin@kpcmp-test.kerala.gov.in',
      name: 'TEST STATE ADMIN - DO NOT USE REAL NAMES',
      role: UserRole.STATE_ADMIN,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('TVM'),
      institutionId: institutionMap.get('DMHP_TVM'),
    },
  });

  // District Coordinator - Thiruvananthapuram
  const coordTvm = await prisma.user.upsert({
    where: { email: 'test.coordinator.tvm@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.coordinator.tvm@kpcmp-test.kerala.gov.in',
      name: 'TEST DISTRICT COORDINATOR TVM - DO NOT USE REAL NAMES',
      role: UserRole.DISTRICT_COORDINATOR,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('TVM'),
      institutionId: institutionMap.get('DMHP_TVM'),
    },
  });

  // District Coordinator - Ernakulam
  const coordEkm = await prisma.user.upsert({
    where: { email: 'test.coordinator.ekm@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.coordinator.ekm@kpcmp-test.kerala.gov.in',
      name: 'TEST DISTRICT COORDINATOR EKM - DO NOT USE REAL NAMES',
      role: UserRole.DISTRICT_COORDINATOR,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('EKM'),
      institutionId: institutionMap.get('DMHP_EKM'),
    },
  });

  // Counsellor 1 - Thiruvananthapuram
  const counsellorTvm = await prisma.user.upsert({
    where: { email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.counsellor.tvm@kpcmp-test.kerala.gov.in',
      name: 'TEST COUNSELLOR TVM - DO NOT USE REAL NAMES',
      role: UserRole.COUNSELLOR,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('TVM'),
      institutionId: institutionMap.get('PHC_TVM'),
    },
  });

  // Counsellor 2 - Ernakulam
  const counsellorEkm = await prisma.user.upsert({
    where: { email: 'test.counsellor.ekm@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.counsellor.ekm@kpcmp-test.kerala.gov.in',
      name: 'TEST COUNSELLOR EKM - DO NOT USE REAL NAMES',
      role: UserRole.COUNSELLOR,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('EKM'),
      institutionId: institutionMap.get('PHC_EKM'),
    },
  });

  // Counsellor 3 - Kozhikode
  const counsellorKkd = await prisma.user.upsert({
    where: { email: 'test.counsellor.kkd@kpcmp-test.kerala.gov.in' },
    update: {},
    create: {
      email: 'test.counsellor.kkd@kpcmp-test.kerala.gov.in',
      name: 'TEST COUNSELLOR KKD - DO NOT USE REAL NAMES',
      role: UserRole.COUNSELLOR,
      status: UserStatus.ACTIVE,
      districtId: districtMap.get('KKD'),
      institutionId: institutionMap.get('SCHOOL_KKD'),
    },
  });

  console.log('✅ Seeded Fake Test Accounts:', {
    stateAdmin: stateAdmin.email,
    coordTvm: coordTvm.email,
    coordEkm: coordEkm.email,
    counsellorTvm: counsellorTvm.email,
    counsellorEkm: counsellorEkm.email,
    counsellorKkd: counsellorKkd.email,
  });

  // 4. Seed Fake Clients & Cases
  console.log('📋 Seeding Fake Clients & Cases...');

  const clientData = [
    {
      id: 'client-test-01',
      displayName: 'TEST CLIENT ALPHA - DO NOT USE REAL NAMES',
      age: 24,
      ageBand: '18-25',
      gender: Gender.FEMALE,
      contactEncrypted: 'DEV_ENC:MDAwMDAwMDAwMA==', // 0000000000
      addressEncrypted: 'DEV_ENC:VGVzdCBBZGRyZXNzLCBUaGlydXZhbmFudGhhcHVyYW0=',
      consentStatus: ConsentStatus.GIVEN,
      isAnonymous: false,
      caseData: {
        id: 'case-test-01',
        caseNumber: 'KPCMP-TVM-2026-0001',
        programmeType: ProgrammeType.GENERAL,
        districtId: districtMap.get('TVM')!,
        institutionId: institutionMap.get('PHC_TVM')!,
        assignedCounsellorId: counsellorTvm.id,
        status: CaseStatus.ACTIVE,
        isEscalated: false,
        currentRiskLevel: RiskLevel.LOW,
      },
    },
    {
      id: 'client-test-02',
      displayName: 'TEST CLIENT ANON BETA - DO NOT USE REAL NAMES',
      pseudonymId: 'KPCMP-ANON-2026-8812',
      age: 16,
      ageBand: '13-17',
      gender: Gender.MALE,
      consentStatus: ConsentStatus.GIVEN,
      isAnonymous: true,
      caseData: {
        id: 'case-test-02',
        caseNumber: 'KPCMP-TVM-2026-0002',
        programmeType: ProgrammeType.SCHOOL_MH,
        districtId: districtMap.get('TVM')!,
        institutionId: institutionMap.get('SCHOOL_TVM')!,
        assignedCounsellorId: counsellorTvm.id,
        status: CaseStatus.NEW_INTAKE,
        isEscalated: false,
        currentRiskLevel: RiskLevel.MODERATE,
      },
    },
    {
      id: 'client-test-03',
      displayName: 'TEST CLIENT GAMMA - DO NOT USE REAL NAMES',
      age: 68,
      ageBand: '60+',
      gender: Gender.MALE,
      contactEncrypted: 'DEV_ENC:MDAwMDAwMDAwMQ==',
      addressEncrypted: 'DEV_ENC:VGVzdCBBZGRyZXNzLCBFcm5ha3VsYW0=',
      consentStatus: ConsentStatus.GIVEN,
      isAnonymous: false,
      caseData: {
        id: 'case-test-03',
        caseNumber: 'KPCMP-EKM-2026-0003',
        programmeType: ProgrammeType.GERIATRIC_MH,
        districtId: districtMap.get('EKM')!,
        institutionId: institutionMap.get('PHC_EKM')!,
        assignedCounsellorId: counsellorEkm.id,
        status: CaseStatus.FOLLOW_UP_DUE,
        isEscalated: true,
        currentRiskLevel: RiskLevel.HIGH,
      },
    },
    {
      id: 'client-test-04',
      displayName: 'TEST CLIENT DELTA - DO NOT USE REAL NAMES',
      age: 32,
      ageBand: '26-40',
      gender: Gender.FEMALE,
      contactEncrypted: 'DEV_ENC:MDAwMDAwMDAwMg==',
      addressEncrypted: 'DEV_ENC:VGVzdCBBZGRyZXNzLCBLb3poaWtvZGU=',
      consentStatus: ConsentStatus.GIVEN,
      isAnonymous: false,
      caseData: {
        id: 'case-test-04',
        caseNumber: 'KPCMP-KKD-2026-0004',
        programmeType: ProgrammeType.SUICIDE_PREVENTION,
        districtId: districtMap.get('KKD')!,
        institutionId: institutionMap.get('SCHOOL_KKD')!,
        assignedCounsellorId: counsellorKkd.id,
        status: CaseStatus.CLOSED_RESOLVED,
        isEscalated: false,
        currentRiskLevel: RiskLevel.NONE,
      },
    },
    {
      id: 'client-test-05',
      displayName: 'TEST CLIENT EPSILON - DO NOT USE REAL NAMES',
      age: 45,
      ageBand: '41-59',
      gender: Gender.MALE,
      contactEncrypted: 'DEV_ENC:MDAwMDAwMDAwMw==',
      addressEncrypted: 'DEV_ENC:VGVzdCBBZGRyZXNzLCBFcm5ha3VsYW0=',
      consentStatus: ConsentStatus.GIVEN,
      isAnonymous: false,
      caseData: {
        id: 'case-test-05',
        caseNumber: 'KPCMP-EKM-2026-0005',
        programmeType: ProgrammeType.SUBSTANCE_ABUSE,
        districtId: districtMap.get('EKM')!,
        institutionId: institutionMap.get('DMHP_EKM')!,
        assignedCounsellorId: counsellorEkm.id,
        status: CaseStatus.CLOSED_REFERRED_OUT,
        isEscalated: true,
        currentRiskLevel: RiskLevel.IMMINENT,
      },
    },
  ];

  for (const item of clientData) {
    const client = await prisma.client.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        displayName: item.displayName,
        pseudonymId: item.pseudonymId,
        age: item.age,
        ageBand: item.ageBand,
        gender: item.gender,
        contactEncrypted: item.contactEncrypted,
        addressEncrypted: item.addressEncrypted,
        consentStatus: item.consentStatus,
        isAnonymous: item.isAnonymous,
      },
    });

    const cData = item.caseData;
    const caseRecord = await prisma.case.upsert({
      where: { id: cData.id },
      update: {},
      create: {
        id: cData.id,
        caseNumber: cData.caseNumber,
        clientId: client.id,
        programmeType: cData.programmeType,
        districtId: cData.districtId,
        institutionId: cData.institutionId,
        assignedCounsellorId: cData.assignedCounsellorId,
        status: cData.status,
        isEscalated: cData.isEscalated,
        currentRiskLevel: cData.currentRiskLevel,
      },
    });

    // Seed session note for Case 1
    if (caseRecord.id === 'case-test-01') {
      await prisma.sessionNote.upsert({
        where: { id: 'session-test-01' },
        update: {},
        create: {
          id: 'session-test-01',
          caseId: caseRecord.id,
          counsellorId: counsellorTvm.id,
          summary: 'TEST SESSION NOTE - Initial intake psychosocial evaluation completed.',
          riskAssessment: RiskLevel.LOW,
          nextAppointmentDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      // Seed referral for Case 5
    } else if (caseRecord.id === 'case-test-05') {
      await prisma.referral.upsert({
        where: { id: 'referral-test-01' },
        update: {},
        create: {
          id: 'referral-test-01',
          caseId: caseRecord.id,
          fromUserId: counsellorEkm.id,
          toExternalEntity: 'Tele-MANAS Kerala Helpline / NIMHANS Referral Cell',
          status: ReferralStatus.RAISED,
          reason: 'Escalated substance abuse intervention required with crisis response team.',
          slaDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }

    // Seed Audit Log
    await prisma.auditLog.create({
      data: {
        actorId: counsellorTvm.id,
        action: AuditAction.CREATE,
        entityType: 'Case',
        entityId: caseRecord.id,
        reasonCode: 'ROUTINE_INTAKE',
        details: 'Initial case creation seed record',
      },
    });
  }

  console.log('✅ Seeded 5 Fake Clients & Cases with Session Notes & Referrals.');
  console.log('🎉 Seed script completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
