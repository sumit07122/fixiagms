import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { handleGenerateAiPlan } from './src/server/aiHandler';
import {
  handleDeleteTenant,
  handleExtendTenantSubscription,
  handleGetAuditLogs,
  handleProvisionGym,
  handleStartInspectSession,
  handleStopInspectSession,
} from './src/server/routes/adminRoutes';
import {
  handleBillingStatus,
  handleCashfreeVerify,
  handleCashfreeWebhook,
  handleCreateCashfreeOrder,
  handleCreateUpiOrder,
  handlePublicContactSubmit,
  handleSuperAdminReviewUtr,
  handleUpiWebhook,
  handleVerifyUpiUtr,
} from './src/server/routes/billingRoutes';
import {
  handleErpExpenses,
  handleErpInstallments,
  handleErpOperations,
  handleErpPos,
  handleErpPtSettlements,
  handleGetErpOverview,
} from './src/server/routes/erpRoutes';
import {
  handleClaimOwnerInvite,
  handleGetPublicClub,
  handleRegisterGym,
  handleSubmitClubTrialLead,
} from './src/server/routes/onboardingRoutes';
import {
  handleAssignWorkoutPlan,
  handleAttendanceCheckOut,
  handleCreateBranch,
  handleDeleteBranch,
  handleEnrollMember,
  handleGetStaffRoster,
  handleImportMembersCsv,
  handleManageStaffMember,
  handleManualOrPassCheckIn,
  handleRecordManualPayment,
  handleRenewMember,
  handleUpdateAttendanceSettings,
  handleUpdateErpSettings,
  handleUpdateStaffRole,
} from './src/server/routes/authorityRoutes';
import {
  handleBiometricCheckIn,
  handleBookClass,
  handleCancelClassBooking,
  handleCreateStoreOrder,
  handleGeofenceAttendance,
  handleJoinClassWaitlist,
  handleJoinTrainerWithInvite,
  handleMemberFreezeRequest,
  handleMemberCancelStoreOrder,
  handleMemberUnfreezeRequest,
  handleMemberUpiCreateOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
  handleOwnerReviewStoreOrder,
} from './src/server/routes/operationsRoutes';
import {
  handleDeleteMyAccount,
  handleExportMyData,
  handleGenerateMemberClaimCode,
  handleRedeemMemberClaimCode,
} from './src/server/routes/privacyAndClaimRoutes';
import { enforceRateLimit, RATE_LIMIT_POLICIES } from './src/server/rateLimit';
import { isAllowedCorsOrigin } from './src/utils/securityHelpers';
import {
  buildHealthPayload,
  captureServerException,
  initServerObservability,
  logApiRequest,
  logInfo,
  sanitizeRequestId,
} from './src/server/observability';
import { buildSecurityHeaders } from './src/server/securityHeaders';
import { verifyAppCheckHeaderIfEnforced } from './src/server/appCheck';

type RawBodyRequest = express.Request & { rawBody?: string; requestId?: string };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

initServerObservability();

function resolveClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (Array.isArray(forwarded)) {
    return forwarded[0] || req.ip || 'unknown';
  }
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || 'unknown';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(async (req, res, next) => {
    const startMs = Date.now();
    const requestId = sanitizeRequestId(req.headers['x-request-id']);
    (req as RawBodyRequest).requestId = requestId;

    const isApiRoute = req.path.startsWith('/api/');
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;

    const securityHeaders = buildSecurityHeaders({
      isProduction,
      isApiRoute,
      host,
      requestId,
    });
    for (const [key, value] of Object.entries(securityHeaders)) {
      res.setHeader(key, value);
    }

    if (isApiRoute) {
      res.on('finish', () => {
        logApiRequest({
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - startMs,
          ip: resolveClientIp(req),
        });
      });

      const origin = req.headers.origin;
      if (origin && !req.path.startsWith('/api/webhooks/')) {
        if (isAllowedCorsOrigin(origin, host)) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader(
            'Access-Control-Allow-Headers',
            'Content-Type, Authorization, X-Biometric-Secret, X-Inspect-Session-Id, X-Firebase-AppCheck, X-Request-Id',
          );
        } else if (req.path !== '/api/health') {
          return res.status(403).json({
            error: 'Cross-origin request blocked by CORS policy.',
            requestId,
          });
        }
      }

      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }

      if (req.path !== '/api/health' && !req.path.startsWith('/api/webhooks/')) {
        const appCheck = await verifyAppCheckHeaderIfEnforced(req.headers);
        if (!appCheck.allowed) {
          return res.status(401).json({
            error: appCheck.error || 'Invalid Firebase App Check token.',
            requestId,
          });
        }
      }

      if (req.path !== '/api/health') {
        try {
          const ip = resolveClientIp(req);
          const rate = await enforceRateLimit({
            policy: RATE_LIMIT_POLICIES.apiGlobal,
            ip,
          });
          if (!rate.allowed) {
            res.setHeader('Retry-After', String(rate.retryAfterSec));
            return res.status(429).json({
              error: `Rate limit exceeded. Please wait ${rate.retryAfterSec}s before retrying.`,
              requestId,
            });
          }
        } catch (err) {
          captureServerException(err, { path: req.path, requestId, subsystem: 'rate_limit' });
          return res.status(503).json({
            error: 'Rate-limiting service temporarily unavailable. Please retry shortly.',
            requestId,
          });
        }
      }
    }

    next();
  });

  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    const payload = buildHealthPayload();
    res.status(payload.ok ? 200 : 503).json(payload);
  });

  // Express 4 error-safe async route wrapper helper
  const sendSafe = async (
    res: express.Response,
    fn: () => Promise<{ status: number; headers?: Record<string, string>; body: unknown }>,
  ) => {
    try {
      const result = await fn();
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      return res.status(result.status).json(result.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error.';
      const requestId = res.getHeader('X-Request-Id');
      captureServerException(err, {
        requestId: typeof requestId === 'string' ? requestId : undefined,
        subsystem: 'express_api_route',
      });
      return res.status(500).json({
        error: isProduction ? 'Internal server error.' : message,
        ...(typeof requestId === 'string' ? { requestId } : {}),
      });
    }
  };

  app.post('/api/ai/generate-plan', (req, res) =>
    void sendSafe(res, () =>
      handleGenerateAiPlan({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/billing/upi/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleCreateUpiOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/billing/upi/verify-utr', (req, res) =>
    void sendSafe(res, () =>
      handleVerifyUpiUtr({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.get('/api/billing/status', (req, res) =>
    void sendSafe(res, () =>
      handleBillingStatus({
        authHeader: req.headers.authorization,
        query: req.query as Record<string, string | string[] | undefined>,
      }),
    ),
  );

  app.post('/api/billing/cashfree/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleCreateCashfreeOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/billing/cashfree/verify', (req, res) =>
    void sendSafe(res, () =>
      handleCashfreeVerify({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/webhooks/upi', (req, res) =>
    void sendSafe(res, () => {
      const rawReq = req as RawBodyRequest;
      const rawBody = rawReq.rawBody ?? JSON.stringify(req.body ?? {});
      return handleUpiWebhook({ rawBody, headers: req.headers });
    }),
  );

  app.post('/api/webhooks/cashfree', (req, res) =>
    void sendSafe(res, () => {
      const rawReq = req as RawBodyRequest;
      const rawBody = rawReq.rawBody ?? JSON.stringify(req.body ?? {});
      return handleCashfreeWebhook({ rawBody, headers: req.headers });
    }),
  );

  app.post('/api/admin/billing/review-utr', (req, res) =>
    void sendSafe(res, () =>
      handleSuperAdminReviewUtr({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/public/contact', (req, res) =>
    void sendSafe(res, () =>
      handlePublicContactSubmit({ body: req.body, ip: resolveClientIp(req) }),
    ),
  );

  app.post('/api/member-payments/upi/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleMemberUpiCreateOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/member-payments/upi/verify-utr', (req, res) =>
    void sendSafe(res, () =>
      handleMemberUpiVerifyUtr({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/member-payments/review', (req, res) =>
    void sendSafe(res, () =>
      handleOwnerReviewMemberPayment({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/member-payments/record', (req, res) =>
    void sendSafe(res, () =>
      handleRecordManualPayment({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/classes/book', (req, res) =>
    void sendSafe(res, () =>
      handleBookClass({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/classes/cancel', (req, res) =>
    void sendSafe(res, () =>
      handleCancelClassBooking({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/onboarding/join-trainer', (req, res) =>
    void sendSafe(res, () =>
      handleJoinTrainerWithInvite({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/onboarding/claim-owner', (req, res) =>
    void sendSafe(res, () =>
      handleClaimOwnerInvite({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/members/claim-code', (req, res) =>
    void sendSafe(res, () =>
      handleGenerateMemberClaimCode({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/onboarding/claim-member', (req, res) =>
    void sendSafe(res, () =>
      handleRedeemMemberClaimCode({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.get('/api/privacy/export', (req, res) =>
    void sendSafe(res, () =>
      handleExportMyData({
        authHeader: req.headers.authorization,
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/privacy/delete-account', (req, res) =>
    void sendSafe(res, () =>
      handleDeleteMyAccount({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.get('/api/clubs/public', (req, res) =>
    void sendSafe(res, () =>
      handleGetPublicClub({
        query: req.query as Record<string, string | string[] | undefined>,
      }),
    ),
  );

  app.post('/api/clubs/trial-lead', (req, res) =>
    void sendSafe(res, () =>
      handleSubmitClubTrialLead({
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/admin/tenants/provision', (req, res) =>
    void sendSafe(res, () =>
      handleProvisionGym({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/admin/tenants/extend', (req, res) =>
    void sendSafe(res, () =>
      handleExtendTenantSubscription({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/admin/tenants/delete', (req, res) =>
    void sendSafe(res, () =>
      handleDeleteTenant({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/onboarding/register-gym', (req, res) =>
    void sendSafe(res, () =>
      handleRegisterGym({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/admin/inspect/start', (req, res) =>
    void sendSafe(res, () =>
      handleStartInspectSession({
        authHeader: req.headers.authorization,
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/admin/inspect/stop', (req, res) =>
    void sendSafe(res, () =>
      handleStopInspectSession({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.get('/api/admin/audit-logs', (req, res) =>
    void sendSafe(res, () =>
      handleGetAuditLogs({
        authHeader: req.headers.authorization,
        body: req.body,
        query: req.query as Record<string, string | string[] | undefined>,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/attendance/geofence', (req, res) =>
    void sendSafe(res, () =>
      handleGeofenceAttendance({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/attendance/checkin', (req, res) =>
    void sendSafe(res, () =>
      handleManualOrPassCheckIn({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/attendance/checkout', (req, res) =>
    void sendSafe(res, () =>
      handleAttendanceCheckOut({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/settings/attendance', (req, res) =>
    void sendSafe(res, () =>
      handleUpdateAttendanceSettings({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/biometric/checkin', (req, res) =>
    void sendSafe(res, () =>
      handleBiometricCheckIn({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        biometricSecretHeader: req.headers['x-biometric-secret'],
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/classes/waitlist/join', (req, res) =>
    void sendSafe(res, () =>
      handleJoinClassWaitlist({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/members/enroll', (req, res) =>
    void sendSafe(res, () =>
      handleEnrollMember({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/members/enroll', (req, res) =>
    void sendSafe(res, () =>
      handleEnrollMember({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/members/renew', (req, res) =>
    void sendSafe(res, () =>
      handleRenewMember({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/members/renew', (req, res) =>
    void sendSafe(res, () =>
      handleRenewMember({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/members/import-csv', (req, res) =>
    void sendSafe(res, () =>
      handleImportMembersCsv({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/branches', (req, res) =>
    void sendSafe(res, () =>
      handleCreateBranch({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/branches/delete', (req, res) =>
    void sendSafe(res, () =>
      handleDeleteBranch({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/trainer/workouts/assign', (req, res) =>
    void sendSafe(res, () =>
      handleAssignWorkoutPlan({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/members/freeze', (req, res) =>
    void sendSafe(res, () =>
      handleMemberFreezeRequest({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/members/unfreeze', (req, res) =>
    void sendSafe(res, () =>
      handleMemberUnfreezeRequest({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/staff/role', (req, res) =>
    void sendSafe(res, () =>
      handleUpdateStaffRole({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/store/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleCreateStoreOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/store/cancel-order', (req, res) =>
    void sendSafe(res, () =>
      handleMemberCancelStoreOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/store/review-order', (req, res) =>
    void sendSafe(res, () =>
      handleOwnerReviewStoreOrder({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.get('/api/erp/overview', (req, res) =>
    void sendSafe(res, () =>
      handleGetErpOverview({
        authHeader: req.headers.authorization,
        body: req.body,
        query: req.query as Record<string, string | string[] | undefined>,
      }),
    ),
  );

  app.post('/api/erp/expenses', (req, res) =>
    void sendSafe(res, () =>
      handleErpExpenses({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/erp/pt-settlements', (req, res) =>
    void sendSafe(res, () =>
      handleErpPtSettlements({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/erp/installments', (req, res) =>
    void sendSafe(res, () =>
      handleErpInstallments({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/erp/pos', (req, res) =>
    void sendSafe(res, () =>
      handleErpPos({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.post('/api/erp/operations', (req, res) =>
    void sendSafe(res, () =>
      handleErpOperations({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
      }),
    ),
  );

  app.get('/api/owner/staff/roster', (req, res) =>
    void sendSafe(res, () =>
      handleGetStaffRoster({
        authHeader: req.headers.authorization,
        body: req.body,
        query: req.query as Record<string, string | string[] | undefined>,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/staff/manage', (req, res) =>
    void sendSafe(res, () =>
      handleManageStaffMember({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  app.post('/api/owner/settings/erp', (req, res) =>
    void sendSafe(res, () =>
      handleUpdateErpSettings({
        authHeader: req.headers.authorization,
        inspectSessionId: req.headers['x-inspect-session-id'],
        body: req.body,
        ip: resolveClientIp(req),
      }),
    ),
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build output not found.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logInfo('server_started', {
      port: PORT,
      environment: isProduction ? 'production' : 'development',
    });
  });
}

startServer().catch((err) => {
  captureServerException(err, { subsystem: 'server_boot' });
  process.exit(1);
});
