export interface RazorpayCreateOrderInput {
  purpose: 'saas_pro_upgrade' | 'member_plan_renewal';
  tenantId: string;
  planId?: string;
  memberId?: string;
}

export interface RazorpayVerifyResult {
  verified: boolean;
  orderId: string;
  paymentId: string;
  status: string;
  amountPaidPaise: number;
  notes: Record<string, string>;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: RazorpayOptions) => {
    open: () => void;
    on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
  };
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const win = window as RazorpayWindow;
  if (win.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as RazorpayWindow).Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as RazorpayWindow).Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export async function launchRazorpayCheckout(params: {
  idToken: string;
  orderInput: RazorpayCreateOrderInput;
  businessName: string;
  prefill?: { name?: string; email?: string; contact?: string };
  themeColor?: string;
}): Promise<RazorpayVerifyResult> {
  const createRes = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify(params.orderInput),
  });

  const orderData = (await createRes.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    keyId?: string;
    orderId?: string;
    amount?: number;
    currency?: string;
    description?: string;
    notes?: Record<string, string>;
  };

  if (!createRes.ok || !orderData.keyId || !orderData.orderId) {
    throw new Error(
      orderData.error ||
        'Unable to start Razorpay checkout. Ensure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are configured.',
    );
  }

  const loaded = await loadRazorpayCheckoutScript();
  const RazorpayCtor = (window as RazorpayWindow).Razorpay;
  if (!loaded || !RazorpayCtor) {
    throw new Error(
      `Order ${orderData.orderId} created, but Razorpay Checkout script could not load. Check your network connection or disable script blockers.`,
    );
  }

  const paymentResponse = await new Promise<RazorpaySuccessResponse>((resolve, reject) => {
    const instance = new RazorpayCtor({
      key: orderData.keyId!,
      amount: orderData.amount ?? 0,
      currency: orderData.currency ?? 'INR',
      name: params.businessName || 'FIXIA GymOS',
      description: orderData.description || 'Membership Checkout',
      order_id: orderData.orderId!,
      prefill: params.prefill,
      notes: orderData.notes,
      theme: { color: params.themeColor || '#10b981' },
      handler: (response) => resolve(response),
      modal: {
        ondismiss: () => reject(new Error('Checkout cancelled before payment completion.')),
      },
    });

    instance.on('payment.failed', (failure) => {
      reject(
        new Error(
          failure?.error?.description || 'Payment failed in Razorpay checkout. Please try again.',
        ),
      );
    });
    instance.open();
  });

  const verifyRes = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify(paymentResponse),
  });

  const verifyData = (await verifyRes.json().catch(() => ({}))) as Partial<RazorpayVerifyResult> & {
    error?: string;
  };

  if (!verifyRes.ok || !verifyData.verified || !verifyData.paymentId) {
    throw new Error(verifyData.error || 'Payment verification failed on server.');
  }

  return {
    verified: true,
    orderId: verifyData.orderId || paymentResponse.razorpay_order_id,
    paymentId: verifyData.paymentId,
    status: verifyData.status || 'paid',
    amountPaidPaise: verifyData.amountPaidPaise ?? orderData.amount ?? 0,
    notes: verifyData.notes ?? {},
  };
}
