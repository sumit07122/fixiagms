import { handleGenerateAiPlan } from './aiHandler.js';
import {
  handleDeleteTenant,
  handleExtendTenantSubscription,
  handleGetAuditLogs,
  handleProvisionGym,
  handleStartInspectSession,
  handleStopInspectSession,
} from './routes/adminRoutes.js';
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
} from './routes/billingRoutes.js';
import {
  handleErpExpenses,
  handleErpInstallments,
  handleErpOperations,
  handleErpPos,
  handleErpPtSettlements,
  handleGetErpOverview,
} from './routes/erpRoutes.js';
import {
  handleClaimOwnerInvite,
  handleGetPublicClub,
  handleRegisterGym,
  handleSubmitClubTrialLead,
  handleSwitchWorkspace,
} from './routes/onboardingRoutes.js';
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
} from './routes/authorityRoutes.js';
import {
  handleBiometricCheckIn,
  handleBookClass,
  handleCancelClassBooking,
  handleCreateStoreOrder,
  handleGeofenceAttendance,
  handleJoinClassWaitlist,
  handleJoinTrainerWithInvite,
  handleMemberCancelStoreOrder,
  handleMemberFreezeRequest,
  handleMemberUnfreezeRequest,
  handleMemberUpiCreateOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
  handleOwnerReviewStoreOrder,
} from './routes/operationsRoutes.js';
import {
  handleDeleteMyAccount,
  handleExportMyData,
  handleGenerateMemberClaimCode,
  handleRedeemMemberClaimCode,
} from './routes/privacyAndClaimRoutes.js';
import {
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from './rateLimit.js';
import { isAllowedCorsOrigin } from '../utils/securityHelpers.js';
import {
  buildHealthPayload,
  captureServerException,
  initServerObservability,
  logApiRequest,
  sanitizeRequestId,
} from './observability.js';
import { buildSecurityHeaders } from './securityHeaders.js';
import { verifyAppCheckHeaderIfEnforced } from './appCheck.js';

initServerObservability();

export interface VercelDispatchRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  rawBody?: string;
  ip?: string;
  rateLimitStore?: DistributedRateLimitStore;
}

export interface VercelDispatchResponse {
  status: number;
  allow?: string;
  headers?: Record<string, string>;
  body: unknown;
}

interface RouteDefinition {
  method: 'GET' | 'POST';
  handler: (
    req: VercelDispatchRequest,
  ) => Promise<{ status: number; headers?: Record<string, string>; body: unknown }>;
}

const getAuthHeader = (headers?: Record<string, string | string[] | undefined>) =>
  headers?.authorization;

const getInspectHeader = (headers?: Record<string, string | string[] | undefined>) =>
  headers?.['x-inspect-session-id'];

const getClientIp = (req: VercelDispatchRequest): string | undefined => {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (Array.isArray(forwarded)) {
    return forwarded[0];
  }
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim();
  }
  return req.ip;
};

const ROUTES: Record<string, RouteDefinition> = {
  '/api/health': {
    method: 'GET',
    handler: async () => {
      const payload = buildHealthPayload();
      return {
        status: payload.ok ? 200 : 503,
        body: payload,
      };
    },
  },
  '/api/ai/generate-plan': {
    method: 'POST',
    handler: async (req) =>
      handleGenerateAiPlan({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
        rateLimitStore: req.rateLimitStore,
      }),
  },
  '/api/billing/upi/create-order': {
    method: 'POST',
    handler: async (req) =>
      handleCreateUpiOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/billing/upi/verify-utr': {
    method: 'POST',
    handler: async (req) =>
      handleVerifyUpiUtr({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/billing/status': {
    method: 'GET',
    handler: async (req) =>
      handleBillingStatus({
        authHeader: getAuthHeader(req.headers),
        query: req.query ?? {},
      }),
  },
  '/api/billing/cashfree/create-order': {
    method: 'POST',
    handler: async (req) =>
      handleCreateCashfreeOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/billing/cashfree/verify': {
    method: 'POST',
    handler: async (req) =>
      handleCashfreeVerify({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/admin/billing/review-utr': {
    method: 'POST',
    handler: async (req) =>
      handleSuperAdminReviewUtr({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/public/contact': {
    method: 'POST',
    handler: async (req) =>
      handlePublicContactSubmit({
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/member-payments/upi/create-order': {
    method: 'POST',
    handler: async (req) =>
      handleMemberUpiCreateOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/member-payments/upi/verify-utr': {
    method: 'POST',
    handler: async (req) =>
      handleMemberUpiVerifyUtr({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/member-payments/review': {
    method: 'POST',
    handler: async (req) =>
      handleOwnerReviewMemberPayment({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/member-payments/record': {
    method: 'POST',
    handler: async (req) =>
      handleRecordManualPayment({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/classes/book': {
    method: 'POST',
    handler: async (req) =>
      handleBookClass({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/classes/cancel': {
    method: 'POST',
    handler: async (req) =>
      handleCancelClassBooking({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/onboarding/join-trainer': {
    method: 'POST',
    handler: async (req) =>
      handleJoinTrainerWithInvite({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/onboarding/claim-owner': {
    method: 'POST',
    handler: async (req) =>
      handleClaimOwnerInvite({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/members/claim-code': {
    method: 'POST',
    handler: async (req) =>
      handleGenerateMemberClaimCode({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/onboarding/claim-member': {
    method: 'POST',
    handler: async (req) =>
      handleRedeemMemberClaimCode({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/privacy/export': {
    method: 'GET',
    handler: async (req) =>
      handleExportMyData({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/privacy/delete-account': {
    method: 'POST',
    handler: async (req) =>
      handleDeleteMyAccount({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/clubs/public': {
    method: 'GET',
    handler: async (req) =>
      handleGetPublicClub({
        query: req.query ?? {},
      }),
  },
  '/api/clubs/trial-lead': {
    method: 'POST',
    handler: async (req) =>
      handleSubmitClubTrialLead({
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/tenants/provision': {
    method: 'POST',
    handler: async (req) =>
      handleProvisionGym({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/tenants/extend': {
    method: 'POST',
    handler: async (req) =>
      handleExtendTenantSubscription({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/tenants/delete': {
    method: 'POST',
    handler: async (req) =>
      handleDeleteTenant({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/webhooks/upi': {
    method: 'POST',
    handler: async (req) =>
      handleUpiWebhook({
        headers: req.headers ?? {},
        rawBody:
          typeof req.rawBody === 'string'
            ? req.rawBody
            : typeof req.body === 'string'
              ? req.body
              : JSON.stringify(req.body ?? {}),
      }),
  },
  '/api/webhooks/cashfree': {
    method: 'POST',
    handler: async (req) =>
      handleCashfreeWebhook({
        headers: req.headers ?? {},
        rawBody:
          typeof req.rawBody === 'string'
            ? req.rawBody
            : typeof req.body === 'string'
              ? req.body
              : JSON.stringify(req.body ?? {}),
      }),
  },
  '/api/onboarding/register-gym': {
    method: 'POST',
    handler: async (req) =>
      handleRegisterGym({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/onboarding/switch-workspace': {
    method: 'POST',
    handler: async (req) =>
      handleSwitchWorkspace({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/inspect/start': {
    method: 'POST',
    handler: async (req) =>
      handleStartInspectSession({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/inspect/stop': {
    method: 'POST',
    handler: async (req) =>
      handleStopInspectSession({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/audit-logs': {
    method: 'GET',
    handler: async (req) =>
      handleGetAuditLogs({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        query: req.query ?? {},
        ip: getClientIp(req),
      }),
  },
  '/api/attendance/geofence': {
    method: 'POST',
    handler: async (req) =>
      handleGeofenceAttendance({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/attendance/checkin': {
    method: 'POST',
    handler: async (req) =>
      handleManualOrPassCheckIn({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/attendance/checkout': {
    method: 'POST',
    handler: async (req) =>
      handleAttendanceCheckOut({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/settings/attendance': {
    method: 'POST',
    handler: async (req) =>
      handleUpdateAttendanceSettings({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/biometric/checkin': {
    method: 'POST',
    handler: async (req) =>
      handleBiometricCheckIn({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        biometricSecretHeader: req.headers?.['x-biometric-secret'],
        ip: getClientIp(req),
      }),
  },
  '/api/classes/waitlist/join': {
    method: 'POST',
    handler: async (req) =>
      handleJoinClassWaitlist({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/members/enroll': {
    method: 'POST',
    handler: async (req) =>
      handleEnrollMember({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/members/enroll': {
    method: 'POST',
    handler: async (req) =>
      handleEnrollMember({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/members/renew': {
    method: 'POST',
    handler: async (req) =>
      handleRenewMember({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/members/renew': {
    method: 'POST',
    handler: async (req) =>
      handleRenewMember({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/members/import-csv': {
    method: 'POST',
    handler: async (req) =>
      handleImportMembersCsv({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/branches': {
    method: 'POST',
    handler: async (req) =>
      handleCreateBranch({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/branches/delete': {
    method: 'POST',
    handler: async (req) =>
      handleDeleteBranch({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/trainer/workouts/assign': {
    method: 'POST',
    handler: async (req) =>
      handleAssignWorkoutPlan({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/members/freeze': {
    method: 'POST',
    handler: async (req) =>
      handleMemberFreezeRequest({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/members/unfreeze': {
    method: 'POST',
    handler: async (req) =>
      handleMemberUnfreezeRequest({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/staff/role': {
    method: 'POST',
    handler: async (req) =>
      handleUpdateStaffRole({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/store/create-order': {
    method: 'POST',
    handler: async (req) =>
      handleCreateStoreOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/store/cancel-order': {
    method: 'POST',
    handler: async (req) =>
      handleMemberCancelStoreOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/store/review-order': {
    method: 'POST',
    handler: async (req) =>
      handleOwnerReviewStoreOrder({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/erp/overview': {
    method: 'GET',
    handler: async (req) =>
      handleGetErpOverview({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        query: req.query ?? {},
      }),
  },
  '/api/erp/expenses': {
    method: 'POST',
    handler: async (req) =>
      handleErpExpenses({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/pt-settlements': {
    method: 'POST',
    handler: async (req) =>
      handleErpPtSettlements({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/installments': {
    method: 'POST',
    handler: async (req) =>
      handleErpInstallments({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/pos': {
    method: 'POST',
    handler: async (req) =>
      handleErpPos({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/operations': {
    method: 'POST',
    handler: async (req) =>
      handleErpOperations({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/owner/staff/roster': {
    method: 'GET',
    handler: async (req) =>
      handleGetStaffRoster({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        query: req.query ?? {},
        ip: getClientIp(req),
      }),
  },
  '/api/owner/staff/manage': {
    method: 'POST',
    handler: async (req) =>
      handleManageStaffMember({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/owner/settings/erp': {
    method: 'POST',
    handler: async (req) =>
      handleUpdateErpSettings({
        authHeader: getAuthHeader(req.headers),
        inspectSessionId: getInspectHeader(req.headers),
        body: req.body,
        ip: getClientIp(req),
      }),
  },
};

export function normalizeApiPathname(url?: string, queryRoute?: string | string[]): string {
  if (url) {
    try {
      const parsed = new URL(url, 'http://localhost');
      const clean = parsed.pathname.replace(/\/+$/, '');
      if (clean.startsWith('/api') && clean !== '/api/index') {
        return clean;
      }
    } catch {
      // fall through to queryRoute
    }
  }

  if (Array.isArray(queryRoute) && queryRoute.length > 0) {
    return `/api/${queryRoute.join('/')}`.replace(/\/+$/, '');
  }
  if (typeof queryRoute === 'string' && queryRoute.trim()) {
    return `/api/${queryRoute.replace(/^\/+/, '')}`.replace(/\/+$/, '');
  }
  return '/api';
}

export async function dispatchVercelApiRequest(
  req: VercelDispatchRequest,
): Promise<VercelDispatchResponse> {
  const startMs = Date.now();
  const pathname = normalizeApiPathname(req.url, req.query?.__route ?? req.query?.route);
  const method = (req.method || 'GET').toUpperCase();
  const requestId = sanitizeRequestId(req.headers?.['x-request-id']);
  const isProduction = process.env.NODE_ENV === 'production';

  const rawOrigin = req.headers?.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  const rawHost = req.headers?.['x-forwarded-host'] ?? req.headers?.host;
  const host = Array.isArray(rawHost) ? rawHost[0] : rawHost;

  const baseHeaders = buildSecurityHeaders({
    isProduction,
    isApiRoute: true,
    host,
    requestId,
  });

  const finalize = (res: VercelDispatchResponse): VercelDispatchResponse => {
    logApiRequest({
      requestId,
      method,
      path: pathname,
      status: res.status,
      durationMs: Date.now() - startMs,
      ip: getClientIp(req),
    });
    return {
      ...res,
      headers: {
        ...baseHeaders,
        ...(res.headers ?? {}),
      },
    };
  };

  if (origin && !pathname.startsWith('/api/webhooks/')) {
    if (isAllowedCorsOrigin(origin, host)) {
      baseHeaders['Access-Control-Allow-Origin'] = origin;
      baseHeaders['Vary'] = 'Origin';
      baseHeaders['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      baseHeaders['Access-Control-Allow-Headers'] =
        'Content-Type, Authorization, X-Biometric-Secret, X-Inspect-Session-Id, X-Firebase-AppCheck, X-Request-Id';
    } else if (pathname !== '/api/health') {
      return finalize({
        status: 403,
        body: { error: 'Cross-origin request blocked by CORS policy.', requestId },
      });
    }
  }

  if (method === 'OPTIONS') {
    return finalize({
      status: 204,
      body: null,
    });
  }

  if (pathname !== '/api/health' && !pathname.startsWith('/api/webhooks/')) {
    const appCheck = await verifyAppCheckHeaderIfEnforced(req.headers);
    if (!appCheck.allowed) {
      return finalize({
        status: 401,
        body: { error: appCheck.error || 'Invalid Firebase App Check token.', requestId },
      });
    }
  }

  if (pathname !== '/api/health') {
    const clientIp = getClientIp(req) || 'unknown';
    try {
      const rate = await enforceRateLimit({
        policy: RATE_LIMIT_POLICIES.apiGlobal,
        ip: clientIp,
        store: req.rateLimitStore,
      });
      if (!rate.allowed) {
        return finalize({
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSec) },
          body: {
            error: `Rate limit exceeded. Please wait ${rate.retryAfterSec}s before retrying.`,
            requestId,
          },
        });
      }
    } catch (rateErr) {
      captureServerException(rateErr, { path: pathname, method, requestId, subsystem: 'rate_limit' });
      return finalize({
        status: 503,
        body: { error: 'Rate limit service temporarily unavailable.', requestId },
      });
    }
  }

  const route = ROUTES[pathname];
  if (!route) {
    return finalize({
      status: 404,
      body: { error: `API endpoint not found: ${pathname}`, requestId },
    });
  }

  if (method !== route.method) {
    return finalize({
      status: 405,
      allow: route.method,
      body: { error: 'Method not allowed.', requestId },
    });
  }

  try {
    const result = await route.handler(req);
    return finalize({
      status: result.status,
      ...(result.headers ? { headers: result.headers } : {}),
      body: result.body,
    });
  } catch (err) {
    captureServerException(err, { path: pathname, method, requestId, subsystem: 'vercel_api_route' });
    const message = err instanceof Error ? err.message : 'Internal server error.';
    return finalize({
      status: 500,
      body: {
        error: isProduction ? 'Internal server error.' : message,
        requestId,
      },
    });
  }
}

