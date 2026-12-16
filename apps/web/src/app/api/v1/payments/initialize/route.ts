import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { PaystackService } from '@hartitudeh/media';
import {
  AppError,
  CREDIT_PACKS,
  InitializePaymentSchema,
  SUBSCRIPTION_PLANS,
} from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = InitializePaymentSchema.parse(await req.json());

    let amountMajor = 0;
    let creditsToGrant = 0;
    let planTier: string | null = null;

    if (body.paymentType === 'subscription') {
      if (!body.planTier) throw new AppError('VALIDATION_ERROR', 'planTier is required.', 400);
      const plan = SUBSCRIPTION_PLANS[body.planTier];
      planTier = plan.tier;
      creditsToGrant = plan.monthlyCredits;
      amountMajor = body.currency === 'USD' ? plan.monthlyPriceUsd : plan.monthlyPriceNgn;
    } else {
      const pack = CREDIT_PACKS.find((p) => p.id === body.creditPackId);
      if (!pack) throw new AppError('VALIDATION_ERROR', 'Invalid creditPackId.', 400);
      creditsToGrant = pack.credits;
      amountMajor = body.currency === 'USD' ? pack.priceUsd : pack.priceNgn;
    }

    const amountMinor = amountMajor * 100; // kobo or cents
    const reference = `HT_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    await query(
      `INSERT INTO payments (
        user_id, provider, reference, payment_type, plan_tier,
        credits_to_grant, amount_minor, currency, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')`,
      [
        user.id,
        body.provider,
        reference,
        body.paymentType,
        planTier,
        creditsToGrant,
        amountMinor,
        body.currency,
      ]
    );

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const session = await PaystackService.initializeTransaction({
      email: user.email,
      amountKobo: amountMinor,
      reference,
      currency: body.currency,
      callbackUrl: body.callbackUrl ?? `${appUrl}/dashboard/billing?reference=${reference}`,
      metadata: {
        userId: user.id,
        paymentType: body.paymentType,
        planTier,
        creditsToGrant,
      },
    });

    return jsonOk(session, 201);
  } catch (err) {
    return jsonError(err);
  }
}
