'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Coins, Plus } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';

interface WalletData {
  balance: number;
  reserved_balance: number;
  lifetime_purchased: number;
  lifetime_used: number;
}

interface CreditTx {
  id: string;
  type: string;
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
}

export default function CreditWalletPage() {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [isUnlimited, setIsUnlimited] = useState(false);
  const [history, setHistory] = useState<CreditTx[]>([]);

  useEffect(() => {
    fetch('/api/v1/credits')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data?.wallet) setWallet(j.data.wallet);
        if (j?.data?.isUnlimited) setIsUnlimited(true);
      })
      .catch(() => undefined);

    fetch('/api/v1/credits/history')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.transactions && setHistory(j.data.transactions))
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Coins className="h-6 w-6 text-indigo-600" /> Credit Wallet
          </h1>
          <p className="text-sm text-slate-600">
            Atomic credit balance, active job reservations, and complete audit ledger.
          </p>
        </div>
        <Link href="/dashboard/billing">
          <Button>
            <Plus className="h-4 w-4" /> Top Up Credits
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Available Balance</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {isUnlimited ? '∞ Unlimited' : (wallet?.balance?.toLocaleString() ?? '—')}
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Reserved in Active Jobs</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{wallet?.reserved_balance ?? 0}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Lifetime Purchased</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{wallet?.lifetime_purchased?.toLocaleString() ?? 0}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-medium text-slate-500">Lifetime Used</div>
          <div className="mt-1 text-2xl font-bold text-slate-700">{wallet?.lifetime_used?.toLocaleString() ?? 0}</div>
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-slate-900 mb-4">Transaction History</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No credit transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Description</th>
                  <th className="py-2.5 pr-4">Amount</th>
                  <th className="py-2.5 pr-4">Balance After</th>
                  <th className="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {history.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4">
                      <Badge variant={tx.amount > 0 ? 'success' : 'default'}>
                        {tx.type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{tx.description}</td>
                    <td className={`py-3 pr-4 font-semibold ${tx.amount > 0 ? 'text-emerald-600' : 'text-slate-700'}`}>
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{tx.balance_after}</td>
                    <td className="py-3 text-slate-500">{new Date(tx.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
