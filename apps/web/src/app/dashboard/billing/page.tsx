'use client';

import React, { useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';
import { CREDIT_PACKS, SUBSCRIPTION_PLANS, type PlanTier } from '@hartitudeh/shared';
import { Badge, Button, Card } from '@/components/ui/primitives';

export default function BillingPage() {
  const [currency, setCurrency] = useState<'NGN' | 'USD'>('NGN');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout(payload: {
    paymentType: 'subscription' | 'credit_pack';
    planTier?: PlanTier;
    creditPackId?: string;
  }) {
    const key = payload.planTier ?? payload.creditPackId ?? 'checkout';
    setLoadingId(key);
    setError(null);
    try {
      const res = await fetch('/api/v1/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          provider: 'paystack',
          currency,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Could not initialize Paystack checkout.');
        return;
      }
      window.location.href = json.data.authorizationUrl;
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="h-6 w-6 text-indigo-600" /> Subscription &amp; Billing
          </h1>
          <p className="text-sm text-slate-600">
            Upgrade your monthly plan or top up credits via Paystack.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            onClick={() => setCurrency('NGN')}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium cursor-pointer ${
              currency === 'NGN' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            NGN (₦)
          </button>
          <button
            onClick={() => setCurrency('USD')}
            className={`rounded-lg px-4 py-1.5 text-xs font-medium cursor-pointer ${
              currency === 'USD' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            USD ($)
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {Object.values(SUBSCRIPTION_PLANS).map((plan) => (
          <Card key={plan.tier} className="flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
              <div className="mt-3 text-2xl font-extrabold text-slate-900">
                {currency === 'NGN' ? `₦${plan.monthlyPriceNgn.toLocaleString()}` : `$${plan.monthlyPriceUsd}`}
                <span className="text-xs font-normal text-slate-500"> / mo</span>
              </div>
              <p className="mt-1 text-xs font-medium text-indigo-600">{plan.monthlyCredits.toLocaleString()} credits / month</p>
            </div>

            {plan.tier !== 'free' ? (
              <Button
                className="mt-6 w-full"
                disabled={loadingId === plan.tier}
                onClick={() => startCheckout({ paymentType: 'subscription', planTier: plan.tier })}
              >
                {loadingId === plan.tier && <Loader2 className="h-4 w-4 animate-spin" />}
                Subscribe
              </Button>
            ) : (
              <Badge className="mt-6 justify-center py-2">Default Free Plan</Badge>
            )}
          </Card>
        ))}
      </div>

      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">One-Time Credit Packs</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <Card key={pack.id} className="flex flex-col justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">{pack.name}</h3>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {currency === 'NGN' ? `₦${pack.priceNgn.toLocaleString()}` : `$${pack.priceUsd}`}
                </p>
              </div>
              <Button
                variant="secondary"
                className="mt-5 w-full"
                disabled={loadingId === pack.id}
                onClick={() => startCheckout({ paymentType: 'credit_pack', creditPackId: pack.id })}
              >
                {loadingId === pack.id && <Loader2 className="h-4 w-4 animate-spin" />}
                Buy {pack.credits} Credits
              </Button>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
