'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, Coins, RefreshCw, Shield, Users } from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

interface AnalyticsData {
  totalRegisteredUsers: number;
  activeSubscribers: number;
  totalVideosGenerated: number;
  failedGenerationPercentage: number;
  totalAiCostUsd: number;
  totalCreditsConsumed: number;
  averageGenerationSeconds: number;
  totalRevenueNgn: number;
}

export default function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [users, setUsers] = useState<Array<{ id: string; email: string; full_name: string; status: string; plan_tier: string; credit_balance: number }>>([]);
  const [providers, setProviders] = useState<Array<{ id: string; slug: string; name: string; category: string; is_enabled: boolean; priority: number; failure_count: number }>>([]);
  const [generations, setGenerations] = useState<Array<{ id: string; user_email: string; job_type: string; status: string; progress: number; error_message?: string }>>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function loadAll(q = '') {
    try {
      const [aRes, uRes, pRes, gRes] = await Promise.all([
        fetch('/api/v1/admin/analytics'),
        fetch(`/api/v1/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
        fetch('/api/v1/admin/providers'),
        fetch('/api/v1/admin/generations'),
      ]);

      if (!aRes.ok) {
        const j = await aRes.json();
        setError(j.error?.message || 'Admin access required.');
        return;
      }

      const [aJson, uJson, pJson, gJson] = await Promise.all([
        aRes.json(),
        uRes.json(),
        pRes.json(),
        gRes.json(),
      ]);
      setAnalytics(aJson.data);
      setUsers(uJson.data?.users ?? []);
      setProviders(pJson.data?.providers ?? []);
      setGenerations(gJson.data?.generations ?? []);
    } catch {
      setError('Failed to load admin console.');
    }
  }

  useEffect(() => {
    loadAll().catch(() => undefined);
  }, []);

  async function toggleUserSuspension(userId: string, currentStatus: string) {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    await fetch(`/api/v1/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadAll(search);
  }

  async function grantManualCredits(userId: string, amount: number) {
    await fetch(`/api/v1/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creditAdjustment: amount, adjustmentReason: 'Admin dashboard adjustment' }),
    });
    await loadAll(search);
  }

  async function toggleProvider(providerId: string, currentEnabled: boolean) {
    await fetch(`/api/v1/admin/providers/${providerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isEnabled: !currentEnabled }),
    });
    await loadAll(search);
  }

  async function retryJob(jobId: string) {
    await fetch(`/api/v1/admin/generations/${jobId}/retry`, { method: 'POST' });
    await loadAll(search);
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] p-4 sm:p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant="warning">Owner Operations Console</Badge>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="h-6 w-6 text-amber-600" /> Hartitudeh Admin Dashboard
          </h1>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to User Dashboard
          </Button>
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Platform Analytics (SRS Section 11) */}
      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <div className="text-xs font-medium text-slate-500">Total Users / Active Subs</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.totalRegisteredUsers} / {analytics.activeSubscribers}
            </div>
          </Card>
          <Card className="p-5">
            <div className="text-xs font-medium text-slate-500">Revenue (NGN)</div>
            <div className="mt-1 text-2xl font-bold text-emerald-600">
              ₦{analytics.totalRevenueNgn.toLocaleString()}
            </div>
          </Card>
          <Card className="p-5">
            <div className="text-xs font-medium text-slate-500">Videos Generated / Failure %</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.totalVideosGenerated} ({analytics.failedGenerationPercentage}%)
            </div>
          </Card>
          <Card className="p-5">
            <div className="text-xs font-medium text-slate-500">AI Provider Cost / Avg Time</div>
            <div className="mt-1 text-2xl font-bold text-amber-600">
              ${analytics.totalAiCostUsd} · {analytics.averageGenerationSeconds}s
            </div>
          </Card>
        </div>
      )}

      {/* AI Provider Management */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Activity className="h-4 w-4 text-indigo-600" /> AI Provider Management
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500 capitalize">
                  {p.category} · Priority {p.priority} · Failures {p.failure_count}
                </div>
              </div>
              <Button
                size="sm"
                variant={p.is_enabled ? 'secondary' : 'outline'}
                onClick={() => toggleProvider(p.id, p.is_enabled)}
              >
                {p.is_enabled ? 'Enabled' : 'Disabled'}
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {/* User Management */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" /> User Management
          </h2>
          <div className="flex gap-2">
            <Input
              placeholder="Search email or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-60"
            />
            <Button size="sm" variant="secondary" onClick={() => loadAll(search)}>
              Search
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Plan</th>
                <th className="py-2 pr-4">Credits</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{u.full_name || u.email}</div>
                    <div className="text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-3 pr-4 uppercase text-slate-700">{u.plan_tier ?? 'free'}</td>
                  <td className="py-3 pr-4 text-slate-800">{u.credit_balance ?? 0}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge>
                  </td>
                  <td className="py-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => grantManualCredits(u.id, 100)}>
                      <Coins className="h-3 w-3" /> +100 Credits
                    </Button>
                    <Button
                      size="sm"
                      variant={u.status === 'suspended' ? 'secondary' : 'danger'}
                      onClick={() => toggleUserSuspension(u.id, u.status)}
                    >
                      {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Generation Monitoring */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Generation Job Monitoring</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Job</th>
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Error</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {generations.map((g) => (
                <tr key={g.id}>
                  <td className="py-3 pr-4 text-slate-900 font-medium capitalize">{g.job_type.replace(/_/g, ' ')}</td>
                  <td className="py-3 pr-4 text-slate-600">{g.user_email}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={g.status === 'completed' ? 'success' : g.status === 'failed' ? 'danger' : 'indigo'}>
                      {g.status} ({g.progress}%)
                    </Badge>
                  </td>
                  <td className="py-3 pr-4 text-rose-600 max-w-xs truncate">{g.error_message || '—'}</td>
                  <td className="py-3">
                    {g.status === 'failed' && (
                      <Button size="sm" variant="outline" onClick={() => retryJob(g.id)}>
                        <RefreshCw className="h-3 w-3" /> Retry
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
