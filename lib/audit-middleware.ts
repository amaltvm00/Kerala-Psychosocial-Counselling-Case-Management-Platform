/**
 * KPCMP Audit Middleware Interceptor
 * Rule #2: Express/Next middleware ensuring every read/write of identifiable client data
 * writes an audit log entry automatically, so it cannot be forgotten by future routes.
 */

import { Request, Response, NextFunction } from 'express';
import { AuthSession } from './auth-scoping';
import { logAuditEvent, AuditActionType } from './audit-logger';

export interface AuthenticatedRequest extends Request {
  session?: AuthSession;
}

/**
 * Express Middleware Interceptor to automatically log reads & writes on Case/Client routes.
 */
export function auditRouteMiddleware(entityType: 'Client' | 'Case' | 'SessionNote' | 'Referral' | 'Analytics' | 'Report') {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    // Capture response send to audit after execution
    const originalSend = res.send;

    res.send = function (body: any) {
      // Execute audit log if session exists
      if (req.session) {
        let action: AuditActionType = 'READ';
        if (req.method === 'POST') action = 'CREATE';
        else if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE';
        else if (req.method === 'DELETE') action = 'DELETE';

        const entityId = (req.params.id as string) || (req.query.id as string) || 'COLLECTION_QUERY';
        const reasonCode = (req.headers['x-reason-code'] as string) || (req.body?.reasonCode as string);

        // Fire and forget audit log without blocking request end
        logAuditEvent({
          actor: {
            id: req.session.userId,
            email: req.session.email,
            name: req.session.name,
            role: req.session.role,
            district: req.session.districtId || 'GLOBAL',
            facilityName: req.session.facilityName,
          },
          action,
          entity: entityType,
          entityId,
          reasonCode,
          details: {
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
          },
        }).catch((err) => console.error('[AUDIT MIDDLEWARE ERROR]', err));
      }

      return originalSend.call(this, body);
    };

    next();
  };
}
