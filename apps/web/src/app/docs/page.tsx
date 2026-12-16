import React from 'react';
import { BookOpen, ShieldAlert, Terminal, Video } from 'lucide-react';
import { PublicFooter, PublicNavbar } from '@/components/public-chrome';
import { Badge, Card } from '@/components/ui/primitives';

export default function DocsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-16">
        <Badge variant="indigo">Documentation &amp; Help Centre</Badge>
        <h1 className="mt-4 text-4xl font-bold text-slate-900">Creator Guides &amp; Platform Architecture</h1>
        <p className="mt-3 text-slate-600">
          Learn how to direct AI videos, manage storyboards, verify likeness consent, and export studio-grade ads.
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <Card>
            <Video className="h-6 w-6 text-indigo-600 mb-3" />
            <h2 className="text-lg font-semibold text-slate-900">1. AI Video Director Workflow</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Enter your goal in plain English. The Director creates a production plan and editable storyboard first so you can refine scenes or adjust pacing before rendering.
            </p>
          </Card>

          <Card>
            <BookOpen className="h-6 w-6 text-violet-600 mb-3" />
            <h2 className="text-lg font-semibold text-slate-900">2. Free B-Roll &amp; Presenter Studio</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Generate multi-scene marketing ads with Pixabay stock B-roll, neural voiceovers, pop captions, and optional Picture-in-Picture presenter clips at zero cost.
            </p>
          </Card>

          <Card>
            <ShieldAlert className="h-6 w-6 text-amber-600 mb-3" />
            <h2 className="text-lg font-semibold text-slate-900">3. Likeness &amp; Voice Consent Policy</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Talking Photo and Voice Cloning require explicit authorization attestation. Unauthorised impersonation of real individuals is strictly prohibited and logged in our audit trail.
            </p>
          </Card>

          <Card>
            <Terminal className="h-6 w-6 text-emerald-600 mb-3" />
            <h2 className="text-lg font-semibold text-slate-900">4. Versioned REST API (/api/v1)</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              All creator actions pass through authenticated REST endpoints (`/api/v1/director/*`, `/api/v1/videos/*`, `/api/v1/storyboards/*`, `/api/v1/render`) backed by render workers.
            </p>
          </Card>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
