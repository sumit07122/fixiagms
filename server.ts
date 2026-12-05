import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createGeminiClient, handleGenerateAiPlan } from './src/server/aiHandler';
import {
  handleExtendTenantSubscription,
  handleGetAuditLogs,
  handleProvisionGym,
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
  handleSubmitClubTrialLead,
} from './src/server/routes/onboardingRoutes';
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
} from './src/server/routes/operationsRoutes';

type RawBodyRequest = express.Request & { rawBody?: string };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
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
    res.json({
      ok: true,
      brand: 'Fixia GMS',
      aiConfigured: Boolean(createGeminiClient()),
    });
  });

  // Express 4 error-safe async route wrapper helper
  const sendSafe = async (
    res: express.Response,
    fn: () => Promise<{ status: number; body: unknown }>,
  ) => {
    try {
      const result = await fn();
      return res.status(result.status).json(result.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error.';
      console.error('API route error:', message);
      return res.status(500).json({ error: message });
    }
  };

  app.post('/api/ai/generate-plan', (req, res) =>
    void sendSafe(res, () =>
      handleGenerateAiPlan({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/billing/upi/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleCreateUpiOrder({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/billing/upi/verify-utr', (req, res) =>
    void sendSafe(res, () =>
      handleVerifyUpiUtr({ authHeader: req.headers.authorization, body: req.body }),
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
      handleCreateCashfreeOrder({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/billing/cashfree/verify', (req, res) =>
    void sendSafe(res, () =>
      handleCashfreeVerify({ authHeader: req.headers.authorization, body: req.body }),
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
      handleSuperAdminReviewUtr({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/public/contact', (req, res) =>
    void sendSafe(res, () => {
      const forwarded = req.headers['x-forwarded-for'];
      const ip = Array.isArray(forwarded)
        ? forwarded[0]
        : forwarded?.split(',')[0]?.trim() || req.ip || 'unknown';
      return handlePublicContactSubmit({ body: req.body, ip });
    }),
  );

  app.post('/api/member-payments/upi/create-order', (req, res) =>
    void sendSafe(res, () =>
      handleMemberUpiCreateOrder({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/member-payments/upi/verify-utr', (req, res) =>
    void sendSafe(res, () =>
      handleMemberUpiVerifyUtr({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/owner/member-payments/review', (req, res) =>
    void sendSafe(res, () =>
      handleOwnerReviewMemberPayment({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/classes/book', (req, res) =>
    void sendSafe(res, () =>
      handleBookClass({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/classes/cancel', (req, res) =>
    void sendSafe(res, () =>
      handleCancelClassBooking({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/onboarding/join-trainer', (req, res) =>
    void sendSafe(res, () =>
      handleJoinTrainerWithInvite({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/onboarding/claim-owner', (req, res) =>
    void sendSafe(res, () =>
      handleClaimOwnerInvite({ authHeader: req.headers.authorization, body: req.body }),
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
    void sendSafe(res, () => {
      const forwarded = req.headers['x-forwarded-for'];
      const ip = Array.isArray(forwarded)
        ? forwarded[0]
        : forwarded?.split(',')[0]?.trim() || req.ip || 'unknown';
      return handleSubmitClubTrialLead({ body: req.body, ip });
    }),
  );

  app.post('/api/admin/tenants/provision', (req, res) =>
    void sendSafe(res, () =>
      handleProvisionGym({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/admin/tenants/extend', (req, res) =>
    void sendSafe(res, () =>
      handleExtendTenantSubscription({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.get('/api/admin/audit-logs', (req, res) =>
    void sendSafe(res, () =>
      handleGetAuditLogs({
        authHeader: req.headers.authorization,
        body: req.body,
        query: req.query as Record<string, string | string[] | undefined>,
      }),
    ),
  );

  app.post('/api/attendance/geofence', (req, res) =>
    void sendSafe(res, () =>
      handleGeofenceAttendance({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/biometric/checkin', (req, res) =>
    void sendSafe(res, () =>
      handleBiometricCheckIn({
        authHeader: req.headers.authorization,
        body: req.body,
        biometricSecretHeader: req.headers['x-biometric-secret'],
      }),
    ),
  );

  app.post('/api/classes/waitlist/join', (req, res) =>
    void sendSafe(res, () =>
      handleJoinClassWaitlist({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/members/freeze', (req, res) =>
    void sendSafe(res, () =>
      handleMemberFreezeRequest({ authHeader: req.headers.authorization, body: req.body }),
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
      handleErpExpenses({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/erp/pt-settlements', (req, res) =>
    void sendSafe(res, () =>
      handleErpPtSettlements({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/erp/installments', (req, res) =>
    void sendSafe(res, () =>
      handleErpInstallments({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/erp/pos', (req, res) =>
    void sendSafe(res, () =>
      handleErpPos({ authHeader: req.headers.authorization, body: req.body }),
    ),
  );

  app.post('/api/erp/operations', (req, res) =>
    void sendSafe(res, () =>
      handleErpOperations({ authHeader: req.headers.authorization, body: req.body }),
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
    console.log(`Fixia GMS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
