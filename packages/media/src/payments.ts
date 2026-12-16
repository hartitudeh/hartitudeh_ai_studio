import crypto from 'node:crypto';
import { ProviderNotConfiguredError, ProviderRequestError } from '@hartitudeh/shared';

export interface InitializePaystackParams {
  email: string;
  amountKobo: number;
  reference: string;
  currency?: 'NGN' | 'USD';
  callbackUrl?: string;
  metadata?: Record<string, unknown>;
}

export const PaystackService = {
  getSecretKey(): string {
    const key = process.env.PAYSTACK_SECRET_KEY;
    if (!key) throw new ProviderNotConfiguredError('paystack', 'PAYSTACK_SECRET_KEY');
    return key;
  },

  async initializeTransaction(params: InitializePaystackParams): Promise<{
    authorizationUrl: string;
    accessCode: string;
    reference: string;
  }> {
    const secret = this.getSecretKey();
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: params.email,
        amount: params.amountKobo,
        reference: params.reference,
        currency: params.currency ?? 'NGN',
        callback_url: params.callbackUrl,
        metadata: params.metadata ?? {},
      }),
    });

    const json = (await res.json()) as {
      status: boolean;
      message: string;
      data?: { authorization_url: string; access_code: string; reference: string };
    };

    if (!res.ok || !json.status || !json.data) {
      throw new ProviderRequestError('paystack', json.message || 'Failed to initialize Paystack transaction', false);
    }

    return {
      authorizationUrl: json.data.authorization_url,
      accessCode: json.data.access_code,
      reference: json.data.reference,
    };
  },

  async verifyTransaction(reference: string): Promise<{
    status: string;
    amountMinor: number;
    currency: string;
    raw: Record<string, unknown>;
  }> {
    const secret = this.getSecretKey();
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const json = (await res.json()) as {
      status: boolean;
      message: string;
      data?: { status: string; amount: number; currency: string };
    };
    if (!res.ok || !json.status || !json.data) {
      throw new ProviderRequestError('paystack', json.message || 'Paystack verification failed', false);
    }
    return {
      status: json.data.status,
      amountMinor: json.data.amount,
      currency: json.data.currency,
      raw: json.data as unknown as Record<string, unknown>,
    };
  },

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
    const secret = process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY;
    if (!secret || !signatureHeader) return false;
    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  },
};
