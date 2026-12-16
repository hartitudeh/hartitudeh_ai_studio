'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Coins,
  FolderKanban,
  Layers,
  Loader2,
  Mic,
  PlusCircle,
  ShoppingBag,
  UserCheck,
  Video,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';

interface DashboardOverviewData {
  profile: { full_name?: string } | null;
  wallet: { balance: number; reserved_balance: number };
  isUnlimited?: boolean;
  subscription: { plan_tier: string; monthly_credits: number };
}

interface ProjectRow {
  id: string;
  title: string;
  project_type: string;
  status: string;
  updated_at: string;
}

export default function DashboardOverviewPage() {
  const [me, setMe] = useState<DashboardOverviewData | null>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [templates, setTemplates] = useState<Array<{ id: string; title: string; category: string; duration_seconds: number }>>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; type: string }>>([]);

  useEffect(() => {
    fetch('/api/v1/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data && setMe(j.data))
      .catch(() => undefined);

    fetch('/api/v1/projects')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.projects && setProjects(j.data.projects))
      .catch(() => undefined);

    fetch('/api/v1/templates')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.templates && setTemplates(j.data.templates))
      .catch(() => undefined);

    fetch('/api/v1/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.notifications && setNotifications(j.data.notifications.slice(0, 4)))
      .catch(() => undefined);
  }, []);

  const completedCount = projects.filter((p) => p.status === 'completed').length;
  const activeCount = projects.filter((p) =>
    ['queued', 'planning', 'generating_assets', 'generating_audio', 'rendering'].includes(p.status)
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back{me?.profile?.full_name ? `, ${me.profile.full_name}` : ''}
          </h1>
          <p className="text-sm text-slate-600">
            Manage your AI video productions, storyboards, voices, and projects in one bright studio.
          </p>
        </div>
        <div className="flex gap-3">
          <Link href="/dashboard/director">
            <Button>
              <Bot className="h-4 w-4" /> Launch AI Director
            </Button>
          </Link>
          <Link href="/dashboard/create">
            <Button variant="outline">
              <PlusCircle className="h-4 w-4" /> Create Video
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Metrics (SRS Section 3.2) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Studio Access</span>
            <Coins className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {me?.isUnlimited ? '∞ Unlimited' : (me?.wallet?.balance?.toLocaleString() ?? '∞ Free')}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Current Plan</span>
            <Badge variant="indigo" className="uppercase">{me?.subscription?.plan_tier ?? 'free'}</Badge>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 capitalize">
            {me?.subscription?.plan_tier ?? 'Free'}
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Projects</span>
            <FolderKanban className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{projects.length}</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Completed Videos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{completedCount}</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Generating Now</span>
            <Loader2 className={`h-4 w-4 text-amber-500 ${activeCount > 0 ? 'animate-spin' : ''}`} />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeCount}</div>
        </Card>
      </div>

      {/* Quick-Create & Recommended Tools */}
      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Quick-Create AI Studios</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { title: 'AI Video Director', desc: 'Turn a plain prompt into a complete multi-scene video.', href: '/dashboard/director', icon: Bot },
            { title: 'Text-to-Video', desc: 'Generate B-roll marketing videos with voiceover & optional presenter PiP.', href: '/dashboard/text-to-video', icon: Video },
            { title: 'Script-to-Video', desc: 'Build & approve an interactive storyboard from any script.', href: '/dashboard/script-to-video', icon: Layers },
            { title: 'Talking Photo', desc: 'Animate an authorised portrait with natural lip sync.', href: '/dashboard/talking-photo', icon: UserCheck },
            { title: 'Product Ad Studio', desc: 'Turn product photos into high-converting video ads.', href: '/dashboard/product-ads', icon: ShoppingBag },
            { title: 'AI Voice Studio', desc: 'Generate realistic neural narration in any style.', href: '/dashboard/voices', icon: Mic },
          ].map((tool) => (
            <Link key={tool.href} href={tool.href}>
              <Card className="h-full hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 mb-3">
                  <tool.icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-slate-900">{tool.title}</h3>
                <p className="mt-1 text-xs text-slate-600">{tool.desc}</p>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Projects, Templates & Account Notifications */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Projects</h2>
            <Link href="/dashboard/projects" className="text-xs font-medium text-indigo-600 hover:text-indigo-500 flex items-center gap-1">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {projects.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No projects yet. Start with the AI Video Director or Text-to-Video studio.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {projects.slice(0, 5).map((proj) => (
                <Link
                  key={proj.id}
                  href={`/dashboard/projects/${proj.id}`}
                  className="flex items-center justify-between py-3 hover:bg-slate-50 px-2 rounded-lg transition-colors"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">{proj.title}</div>
                    <div className="text-xs text-slate-500 capitalize">
                      {proj.project_type.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <Badge variant={proj.status === 'completed' ? 'success' : 'default'}>
                    {proj.status}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="text-base font-semibold text-slate-900 mb-3">Templates</h2>
            <div className="space-y-2.5">
              {templates.slice(0, 3).map((t) => (
                <Link
                  key={t.id}
                  href="/dashboard/templates"
                  className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3 hover:border-indigo-300"
                >
                  <div className="text-xs font-semibold text-slate-900">{t.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {t.category} · {t.duration_seconds}s
                  </div>
                </Link>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-slate-900 mb-3">Account Notifications</h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">No recent notifications.</p>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{n.message}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
