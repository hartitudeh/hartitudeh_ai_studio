import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { PublicFooter, PublicNavbar } from '@/components/public-chrome';
import { Badge, Button, Card } from '@/components/ui/primitives';

export default function FreeAccessPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center">
          <Badge variant="success">
            <Sparkles className="h-3.5 w-3.5" /> 100% Free Forever
          </Badge>
          <h1 className="mt-4 text-4xl font-bold text-slate-900">
            Create Marketing Videos Completely Free
          </h1>
          <p className="mt-3 text-slate-600">
            No subscriptions, no paywalls, and no credit card required. Sign up and start producing marketing content immediately.
          </p>
        </div>

        <Card className="mt-10 border-emerald-200 p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Open Creator Studio</h2>
              <p className="text-sm text-emerald-700 font-medium mt-1">₦0 / $0 · Unlimited access for all creators</p>
            </div>
            <Link href="/register">
              <Button size="lg">
                Create Free Account <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <ul className="mt-6 grid gap-3 sm:grid-cols-2 text-sm text-slate-700">
            {[
              'Unlimited AI Video Director & Script-to-Video',
              'Text-to-Video & Image-to-Video (up to 5 minutes)',
              'Free Neural Voices (Nigerian, US & British accents)',
              'AI Image Studio & Product Advertisement Generator',
              'Scene-Level Video Editor & MP4 Downloads',
              'Saved Projects, Brand Kits & Media Library',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}
