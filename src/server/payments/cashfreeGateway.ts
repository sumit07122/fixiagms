export interface CashfreeConfig {
  appId: string;
  secretKey: string;
  env: 'sandbox' | 'production';
  baseUrl: string;
}

export interface CreateCashfreeOrderParams {
  orderId: string;
  orderAmount: number;
  customerId: string;
  customerEmail: string;
  customerPhone?: string;
  customerName?: string;
  returnUrl: string;
  notifyUrl?: string;
  orderNote?: string;
}

export interface CashfreeOrderResponse {
  orderId: string;
  cfOrderId: string;
  paymentSessionId: string;
  orderStatus: string;
  orderAmount: number;
}

export function getCashfreeConfig(): CashfreeConfig {
  const appId = process.env.CASHFREE_APP_ID?.trim() || '';
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim() || '';
  const env = process.env.CASHFREE_ENV?.trim().toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';

  return {
    appId,
    secretKey,
    env,
    baseUrl: env === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
  };
}

export function isCashfreeConfigured(): boolean {
  const cfg = getCashfreeConfig();
  return Boolean(cfg.appId && cfg.secretKey);
}

export async function createCashfreeOrder(
  params: CreateCashfreeOrderParams,
): Promise<CashfreeOrderResponse> {
  const cfg = getCashfreeConfig();
  if (!cfg.appId || !cfg.secretKey) {
    throw new Error('Cashfree PG credentials are not configured on the server.');
  }

  const sanitizedPhone = (params.customerPhone || '').replace(/\D/g, '').slice(-10) || '9999999999';

  const response = await fetch(`${cfg.baseUrl}/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-version': '2023-08-01',
      'x-client-id': cfg.appId,
      'x-client-secret': cfg.secretKey,
    },
    body: JSON.stringify({
      order_id: params.orderId,
      order_amount: Number(params.orderAmount.toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: params.customerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48),
        customer_email: params.customerEmail,
        customer_phone: sanitizedPhone,
        customer_name: (params.customerName || 'Gym Owner').slice(0, 60),
      },
      order_meta: {
        return_url: params.returnUrl,
        ...(params.notifyUrl ? { notify_url: params.notifyUrl } : {}),
      },
      order_note: params.orderNote || 'Fixia GMS Subscription',
    }),
  });

  const payload = (await response.json()) as {
    order_id?: string;
    cf_order_id?: string | number;
    payment_session_id?: string;
    order_status?: string;
    order_amount?: number;
    message?: string;
  };

  if (!response.ok || !payload.payment_session_id) {
    throw new Error(payload.message || `Cashfree order creation failed (${response.status}).`);
  }

  return {
    orderId: payload.order_id || params.orderId,
    cfOrderId: String(payload.cf_order_id || ''),
    paymentSessionId: payload.payment_session_id,
    orderStatus: payload.order_status || 'ACTIVE',
    orderAmount: Number(payload.order_amount ?? params.orderAmount),
  };
}

export async function fetchCashfreeOrder(orderId: string): Promise<{
  orderId: string;
  cfOrderId: string;
  orderStatus: string;
  orderAmount: number;
}> {
  const cfg = getCashfreeConfig();
  if (!cfg.appId || !cfg.secretKey) {
    throw new Error('Cashfree PG credentials are not configured on the server.');
  }

  const response = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      'x-api-version': '2023-08-01',
      'x-client-id': cfg.appId,
      'x-client-secret': cfg.secretKey,
    },
  });

  const payload = (await response.json()) as {
    order_id?: string;
    cf_order_id?: string | number;
    order_status?: string;
    order_amount?: number;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(payload.message || `Failed to fetch Cashfree order (${response.status}).`);
  }

  return {
    orderId: payload.order_id || orderId,
    cfOrderId: String(payload.cf_order_id || ''),
    orderStatus: payload.order_status || 'UNKNOWN',
    orderAmount: Number(payload.order_amount ?? 0),
  };
}
