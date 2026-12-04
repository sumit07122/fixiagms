import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createGeminiClient, handleGenerateAiPlan } from './src/server/aiHandler';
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
  handleBookClass,
  handleCancelClassBooking,
  handleJoinTrainerWithInvite,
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
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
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

  app.post('/api/ai/generate-plan', async (req, res) => {
    const result = await handleGenerateAiPlan({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/billing/upi/create-order', async (req, res) => {
    const result = await handleCreateUpiOrder({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/billing/upi/verify-utr', async (req, res) => {
    const result = await handleVerifyUpiUtr({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.get('/api/billing/status', async (req, res) => {
    const result = await handleBillingStatus({
      authHeader: req.headers.authorization,
      query: req.query as Record<string, string | string[] | undefined>,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/billing/cashfree/create-order', async (req, res) => {
    const result = await handleCreateCashfreeOrder({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/billing/cashfree/verify', async (req, res) => {
    const result = await handleCashfreeVerify({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/webhooks/upi', async (req, res) => {
    const rawReq = req as RawBodyRequest;
    const rawBody = rawReq.rawBody ?? JSON.stringify(req.body ?? {});
    const result = await handleUpiWebhook({
      rawBody,
      headers: req.headers,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/webhooks/cashfree', async (req, res) => {
    const rawReq = req as RawBodyRequest;
    const rawBody = rawReq.rawBody ?? JSON.stringify(req.body ?? {});
    const result = await handleCashfreeWebhook({
      rawBody,
      headers: req.headers,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/admin/billing/review-utr', async (req, res) => {
    const result = await handleSuperAdminReviewUtr({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/public/contact', async (req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(',')[0]?.trim() || req.ip || 'unknown';
    const result = await handlePublicContactSubmit({
      body: req.body,
      ip,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/member-payments/upi/create-order', async (req, res) => {
    const result = await handleMemberUpiCreateOrder({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/member-payments/upi/verify-utr', async (req, res) => {
    const result = await handleMemberUpiVerifyUtr({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/owner/member-payments/review', async (req, res) => {
    const result = await handleOwnerReviewMemberPayment({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/classes/book', async (req, res) => {
    const result = await handleBookClass({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/classes/cancel', async (req, res) => {
    const result = await handleCancelClassBooking({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

  app.post('/api/onboarding/join-trainer', async (req, res) => {
    const result = await handleJoinTrainerWithInvite({
      authHeader: req.headers.authorization,
      body: req.body,
    });
    return res.status(result.status).json(result.body);
  });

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
