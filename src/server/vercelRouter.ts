import { createGeminiClient, handleGenerateAiPlan } from './aiHandler.js';
import {
  handleExtendTenantSubscription,
  handleGetAuditLogs,
  handleProvisionGym,
} from './routes/adminRoutes.js';
import {
  handleBillingStatus,
  handleCashfreeVerify,
  handleCreateCashfreeOrder,
  handleCreateUpiOrder,
  handlePublicContactSubmit,
  handleSuperAdminReviewUtr,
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
  handleSubmitClubTrialLead,
} from './routes/onboardingRoutes.js';
import {
  handleBiometricCheckIn,
  handleBookClass,
  handleCancelClassBooking,
  handleGeofenceAttendance,
  handleJoinClassWaitlist,
  handleJoinTrainerWithInvite,
  handleMemberFreezeRequest,
  handleMemberUpiCreateOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
} from './routes/operationsRoutes.js';

export interface VercelDispatchRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  ip?: string;
}

export interface VercelDispatchResponse {
  status: number;
  allow?: string;
  body: unknown;
}

interface RouteDefinition {
  method: 'GET' | 'POST';
  handler: (req: VercelDispatchRequest) => Promise<{ status: number; body: unknown }>;
}

const getAuthHeader = (headers?: Record<string, string | string[] | undefined>) =>
  headers?.authorization;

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
    handler: async () => ({
      status: 200,
      body: {
        ok: true,
        brand: 'Fixia GMS',
        aiConfigured: Boolean(createGeminiClient()),
      },
    }),
  },
  '/api/ai/generate-plan': {
    method: 'POST',
    handler: async (req) =>
      handleGenerateAiPlan({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/billing/upi/create-order': {
    method: 'POST',
    handler: async (req) =>
      handleCreateUpiOrder({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/billing/upi/verify-utr': {
    method: 'POST',
    handler: async (req) =>
      handleVerifyUpiUtr({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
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
        body: req.body,
      }),
  },
  '/api/billing/cashfree/verify': {
    method: 'POST',
    handler: async (req) =>
      handleCashfreeVerify({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/admin/billing/review-utr': {
    method: 'POST',
    handler: async (req) =>
      handleSuperAdminReviewUtr({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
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
        body: req.body,
      }),
  },
  '/api/member-payments/upi/verify-utr': {
    method: 'POST',
    handler: async (req) =>
      handleMemberUpiVerifyUtr({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/owner/member-payments/review': {
    method: 'POST',
    handler: async (req) =>
      handleOwnerReviewMemberPayment({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/classes/book': {
    method: 'POST',
    handler: async (req) =>
      handleBookClass({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/classes/cancel': {
    method: 'POST',
    handler: async (req) =>
      handleCancelClassBooking({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/onboarding/join-trainer': {
    method: 'POST',
    handler: async (req) =>
      handleJoinTrainerWithInvite({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/onboarding/claim-owner': {
    method: 'POST',
    handler: async (req) =>
      handleClaimOwnerInvite({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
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
        body: req.body,
        ip: getClientIp(req),
      }),
  },
  '/api/admin/tenants/provision': {
    method: 'POST',
    handler: async (req) =>
      handleProvisionGym({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/admin/tenants/extend': {
    method: 'POST',
    handler: async (req) =>
      handleExtendTenantSubscription({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/admin/audit-logs': {
    method: 'GET',
    handler: async (req) =>
      handleGetAuditLogs({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        query: req.query ?? {},
      }),
  },
  '/api/attendance/geofence': {
    method: 'POST',
    handler: async (req) =>
      handleGeofenceAttendance({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/biometric/checkin': {
    method: 'POST',
    handler: async (req) =>
      handleBiometricCheckIn({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
        biometricSecretHeader: req.headers?.['x-biometric-secret'],
      }),
  },
  '/api/classes/waitlist/join': {
    method: 'POST',
    handler: async (req) =>
      handleJoinClassWaitlist({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/members/freeze': {
    method: 'POST',
    handler: async (req) =>
      handleMemberFreezeRequest({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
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
        body: req.body,
      }),
  },
  '/api/erp/pt-settlements': {
    method: 'POST',
    handler: async (req) =>
      handleErpPtSettlements({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/installments': {
    method: 'POST',
    handler: async (req) =>
      handleErpInstallments({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/pos': {
    method: 'POST',
    handler: async (req) =>
      handleErpPos({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
      }),
  },
  '/api/erp/operations': {
    method: 'POST',
    handler: async (req) =>
      handleErpOperations({
        authHeader: getAuthHeader(req.headers),
        body: req.body,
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
  const pathname = normalizeApiPathname(req.url, req.query?.__route ?? req.query?.route);
  const route = ROUTES[pathname];
  if (!route) {
    return {
      status: 404,
      body: { error: `API endpoint not found: ${pathname}` },
    };
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method !== route.method) {
    return {
      status: 405,
      allow: route.method,
      body: { error: 'Method not allowed.' },
    };
  }

  const result = await route.handler(req);
  return {
    status: result.status,
    body: result.body,
  };
}
