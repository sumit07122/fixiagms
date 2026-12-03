import QRCode from 'qrcode';
import { verifyHmacSha256Hex } from '../../utils/securityHelpers';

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
