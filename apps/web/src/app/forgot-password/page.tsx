'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Film, Loader2 } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Unable to send reset link.');
        return;
      }
      setSent(true);
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-gradient-to-br from-slate-50 via-white to-indigo-50/60">
      <Card className="w-full max-w-md p-8">
        <Link href="/" className="flex items-center gap-2.5 mb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm shadow-indigo-600/20">
            <Film className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold text-slate-900">Hartitudeh AI Studio</span>
        </Link>
        {sent ? (
          <div className="text-center py-4">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">Reset Link Sent</h1>
            <p className="mt-2 text-sm text-slate-600">Check {email} for password recovery instructions.</p>
            <Link href="/login" className="mt-5 block">
              <Button className="w-full">Back to Login</Button>
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Reset your password</h1>
            <p className="mt-1 text-sm text-slate-500">Enter your email to receive a recovery link.</p>
            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <Input
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Button type="submit" disabled={loading} className="w-full">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Reset Link
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
