import React from 'react';
import Link from 'next/link';
import { HelpCircle, ShieldCheck } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

export default function SupportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <HelpCircle className="h-6 w-6 text-indigo-600" /> Help &amp; Support
        </h1>
        <p className="text-sm text-slate-600">
          Tutorials, troubleshooting, and creator safety guidelines.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold text-slate-900">Quick Guides</h2>
          <p className="text-sm text-slate-600">
            Browse step-by-step documentation for the AI Video Director, Storyboard Editor, and B-roll pipelines.
          </p>
          <Link href="/docs">
            <Button variant="secondary" size="sm">Open Documentation</Button>
          </Link>
        </Card>
        <Card className="space-y-3">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Automatic Job Recovery
          </h2>
          <p className="text-sm text-slate-600">
            Free marketing generation runs directly with built-in voiceover, B-roll, and safe fallbacks so projects complete reliably.
          </p>
          <Link href="/dashboard/text-to-video">
            <Button variant="outline" size="sm">Open Video Studio</Button>
          </Link>
        </Card>
      </div>
    </div>
  );
}
