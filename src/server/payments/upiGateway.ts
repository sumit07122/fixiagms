import QRCode from 'qrcode';
import { verifyHmacSha256Hex } from '../../utils/securityHelpers.js';

export interface UpiPayloadParams {
  vpa: string;
  payeeName: string;
  amount: number;
  orderId: string;
  note?: string;
}

export interface UpiDeepLinks {
  gpay: string;
  phonepe: string;
  paytm: string;
  bhim: string;
}

export interface UpiPayloadResult {
  upiLink: string;
  deepLinks: UpiDeepLinks;
  amountFormatted: string;
  vpa: string;
  payeeName: string;
  orderId: string;
}

export interface PlatformUpiDefaults {
  upiVpa: string;
  payeeName: string;
  gatewayActive: boolean;
}

export function getDefaultPlatformUpiConfig(): PlatformUpiDefaults {
  return {
    upiVpa: process.env.DEFAULT_UPI_VPA?.trim() || 'fixiagms@nyes',
    payeeName: process.env.DEFAULT_UPI_PAYEE_NAME?.trim() || 'Fixia GMS',
    gatewayActive: true,
  };
}

export function generateUpiPayload(params: UpiPayloadParams): UpiPayloadResult {
  const cleanVpa = params.vpa.trim();
  if (!cleanVpa || !cleanVpa.includes('@')) {
    throw new Error('Invalid UPI VPA address.');
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const amountFormatted = params.amount.toFixed(2);
  const cleanPayee = (params.payeeName || 'Fixia GMS').trim().slice(0, 60);
  const cleanNote = (params.note || `Order ${params.orderId}`)
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .trim()
    .slice(0, 50);

  const query = new URLSearchParams({
    pa: cleanVpa,
    pn: cleanPayee,
    am: amountFormatted,
    cu: 'INR',
    tn: cleanNote,
    tr: params.orderId.trim(),
  });

  const queryString = query.toString();

  return {
    upiLink: `upi://pay?${queryString}`,
    deepLinks: {
      gpay: `tez://upi/pay?${queryString}`,
      phonepe: `phonepe://pay?${queryString}`,
      paytm: `paytmmp://pay?${queryString}`,
      bhim: `bhim://upi/pay?${queryString}`,
    },
    amountFormatted,
    vpa: cleanVpa,
    payeeName: cleanPayee,
    orderId: params.orderId.trim(),
  };
}

export async function generateUpiQrCode(upiString: string): Promise<string> {
  return QRCode.toDataURL(upiString, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0a0c10',
      light: '#ffffff',
    },
  });
}

export function verifyUtrFormat(utr: string): boolean {
  return /^\d{12}$/.test((utr || '').trim());
}

export function verifyUpiWebhookSignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  return verifyHmacSha256Hex(rawBody, signature, secret);
}

export interface MicroGatewayOrderParams {
  orderId: string;
  amount: number;
  customerMobile?: string;
  redirectUrl: string;
  note?: string;
}

export interface MicroGatewayOrderResult {
  paymentUrl: string;
  providerOrderId?: string;
}

/**
 * Optional zero-fee Indian UPI micro-gateway adapter (Pay0 / ZapUPI / UPIGateway).
 * Uses `UPI_GATEWAY_CREATE_URL` + `UPI_GATEWAY_API_KEY` when configured; otherwise
 * Fixia GMS uses direct NPCI QR + deep links to `fixiagms@nyes` with zero API keys.
 */
export async function createMicroGatewayUpiOrder(
  params: MicroGatewayOrderParams,
): Promise<MicroGatewayOrderResult | null> {
  const createUrl = process.env.UPI_GATEWAY_CREATE_URL?.trim();
  const apiKey = process.env.UPI_GATEWAY_API_KEY?.trim();
  if (!createUrl || !apiKey) {
    return null;
  }

  const res = await fetch(createUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_token: apiKey,
      amount: String(Math.round(params.amount)),
      order_id: params.orderId,
      customer_mobile: (params.customerMobile || '7017936338').replace(/\D+/g, '').slice(-10),
      redirect_url: params.redirectUrl,
      remark1: (params.note || 'Fixia GMS Subscription').slice(0, 50),
    }),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json().catch(() => ({}))) as {
    result?: { payment_url?: string; orderId?: string };
    payment_url?: string;
  };
  const paymentUrl = data.result?.payment_url || data.payment_url;
  if (!paymentUrl) {
    return null;
  }

  return {
    paymentUrl,
    providerOrderId: data.result?.orderId || params.orderId,
  };
}
