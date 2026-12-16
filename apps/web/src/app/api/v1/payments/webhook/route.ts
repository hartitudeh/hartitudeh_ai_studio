import { NextRequest } from 'next/server';
import {
  CreditLedgerService,
  createNotification,
  recordAuditLog,
  withTransaction,
} from '@hartitudeh/db';
import { PaystackService } from '@hartitudeh/media';
import { AppError, SUBSCRIPTION_PLANS, type PlanTier } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-paystack-signature');

    if (!PaystackService.verifyWebhookSignature(rawBody, signature)) {
      throw new AppError('INVALID_SIGNATURE', 'Webhook signature verification failed.', 401);
    }

    const event = JSON.parse(rawBody) as {
      event: string;
      data?: { reference?: string; amount?: number; status?: string };
    };

    if (event.event !== 'charge.success' || !event.data?.reference) {
      return jsonOk({ ignored: true, event: event.event });
    }

    const reference = event.data.reference;

    await withTransaction(async (client) => {
      const payRes = await client.query<{
        id: string;
        user_id: string;
        reference: string;
        payment_type: 'subscription' | 'credit_pack';
        plan_tier: PlanTier | null;
        credits_to_grant: number;
        amount_minor: number;
        status: string;
      }>('SELECT * FROM payments WHERE reference = $1 FOR UPDATE', [reference]);

      const payment = payRes.rows[0];
      if (!payment || payment.status === 'succeeded') {
        return;
      }

      if (event.data?.amount !== undefined && event.data.amount < payment.amount_minor) {
        throw new AppError('AMOUNT_MISMATCH', 'Verified payment amount is less than expected.', 400);
      }

      await client.query(
        `UPDATE payments
         SET status = 'succeeded',
             verified_at = NOW(),
             provider_response = $2::jsonb
         WHERE id = $1`,
        [payment.id, JSON.stringify(event.data)]
      );

      if (payment.payment_type === 'subscription' && payment.plan_tier) {
        const plan = SUBSCRIPTION_PLANS[payment.plan_tier];
        await client.query(
          `UPDATE subscriptions
           SET plan_tier = $2,
               status = 'active',
               monthly_price_ngn = $3,
               monthly_credits = $4,
               current_period_start = NOW(),
               current_period_end = NOW() + INTERVAL '30 days'
           WHERE user_id = $1`,
          [payment.user_id, plan.tier, plan.monthlyPriceNgn, plan.monthlyCredits]
        );
      }

      await CreditLedgerService.grantCredits(
        {
          userId: payment.user_id,
          amount: payment.credits_to_grant,
          type: payment.payment_type === 'subscription' ? 'subscription_allocation' : 'credit_purchase',
          idempotencyKey: `payment:${payment.reference}`,
          referenceType: 'payment',
          referenceId: payment.id,
          description: `Granted ${payment.credits_to_grant} credits (${payment.payment_type})`,
        },
        client
      );

      await createNotification({
        userId: payment.user_id,
        type: 'success',
        title: 'Credits Added',
        message: `${payment.credits_to_grant} credits have been added to your wallet.`,
        actionUrl: '/dashboard/credits',
      });

      await recordAuditLog({
        actorUserId: payment.user_id,
        action: 'payment.verified',
        resourceType: 'payment',
        resourceId: payment.id,
        details: { reference, credits: payment.credits_to_grant },
      });
    });

    return jsonOk({ processed: true, reference });
  } catch (err) {
    return jsonError(err);
  }
}
