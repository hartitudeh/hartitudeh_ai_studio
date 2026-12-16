'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Film, Loader2 } from 'lucide-react';
import { Button, Card, Input, Select } from '@/components/ui/primitives';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('NG');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, country }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Registration failed.');
        return;
      }
      if (json.data?.requiresEmailVerification) {
        setNeedsVerification(true);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error while creating account.');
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

        {needsVerification ? (
          <div className="text-center py-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">Check your email</h1>
            <p className="mt-2 text-sm text-slate-600">
              We sent a verification link to <strong className="text-slate-900">{email}</strong>. Click the link to verify your account and access your free studio.
            </p>
            <Link href="/login" className="mt-6 block">
              <Button className="w-full">Go to Sign In</Button>
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-slate-900">Create your free studio account</h1>
            <p className="mt-1 text-sm text-slate-500">Unlimited free marketing content creation — no payment required</p>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
                <Input
                  required
                  placeholder="Chinedu Okafor"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
                <Input
                  type="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Country / Region</label>
                <Select value={country} onChange={(e) => setCountry(e.target.value)}>
                  <option value="NG">Nigeria (NGN ₦)</option>
                  <option value="GH">Ghana</option>
                  <option value="KE">Kenya</option>
                  <option value="GB">United Kingdom</option>
                  <option value="US">United States (USD $)</option>
                  <option value="INT">International</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Password (min 8 chars)</label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Account
              </Button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500">
              Already have an account?{' '}
              <Link href="/login" className="text-indigo-600 hover:text-indigo-500 font-semibold">
                Sign in
              </Link>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
