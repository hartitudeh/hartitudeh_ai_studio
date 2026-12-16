'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Settings } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

export default function SettingsPage() {
  const [me, setMe] = useState<{ user?: { email: string; role: string }; profile?: { full_name: string; country: string } } | null>(null);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; is_read: boolean }>>([]);

  useEffect(() => {
    fetch('/api/v1/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data && setMe(j.data))
      .catch(() => undefined);

    fetch('/api/v1/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.notifications && setNotifications(j.data.notifications))
      .catch(() => undefined);
  }, []);

  async function markAllRead() {
    await fetch('/api/v1/notifications', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="h-6 w-6 text-indigo-600" /> Account Settings
        </h1>
        <p className="text-sm text-slate-600">Profile details, compliance status, and notifications.</p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Profile Information</h2>
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          <div>
            <span className="text-xs text-slate-500">Full Name</span>
            <p className="text-slate-900 font-medium">{me?.profile?.full_name || '—'}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Email</span>
            <p className="text-slate-900 font-medium">{me?.user?.email || '—'}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Role / Region</span>
            <p className="text-slate-900 font-medium uppercase">{me?.user?.role || 'user'} · {me?.profile?.country || 'NG'}</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600" /> Notifications
          </h2>
          <Button size="sm" variant="outline" onClick={markAllRead}>
            Mark All Read
          </Button>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500">No notifications yet.</p>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div key={n.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
