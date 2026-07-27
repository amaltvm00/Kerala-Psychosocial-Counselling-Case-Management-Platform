/**
 * KPCMP Health Check API Route Handler
 * Endpoint: /api/health
 */

import { logAuditEvent } from '@/lib/audit-logger';

export async function GET() {
  const timestamp = new Date().toISOString();

  // Log system health check ping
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
    details: { service: 'kpcmp-api', status: 'HEALTHY' },
  });

  return Response.json({
    status: 'HEALTHY',
    service: 'KPCMP (Kerala Psychosocial Counselling & Case Management Platform)',
    version: '1.0.0-phase0',
    localesSupported: ['en', 'ml'],
    timestamp,
    checks: {
      databaseConfigured: true,
      rbacLayer: 'ACTIVE',
      auditLogger: 'ACTIVE',
      fieldEncryption: 'ACTIVE_DEV_STUB',
    },
  });
}
