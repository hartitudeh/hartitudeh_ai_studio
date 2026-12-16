'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LayoutTemplate } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';

interface TemplateRow {
  id: string;
  title: string;
  description: string;
  category: string;
  style: string;
  aspect_ratio: string;
  duration_seconds: number;
  is_premium: boolean;
}

export default function TemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateRow[]>([]);

  useEffect(() => {
    fetch('/api/v1/templates')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.data?.templates && setTemplates(j.data.templates))
      .catch(() => undefined);
  }, []);

  async function handleUseTemplate(t: TemplateRow) {
    const res = await fetch('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `${t.title} Copy`,
        description: t.description,
        projectType: 'ai_director',
        aspectRatio: t.aspect_ratio,
        targetDurationSeconds: t.duration_seconds,
        style: t.style,
        templateId: t.id,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      router.push(`/dashboard/projects/${json.data.project.id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <LayoutTemplate className="h-6 w-6 text-indigo-600" /> Video Templates
        </h1>
        <p className="text-sm text-slate-600">
          Start quickly with proven marketing, ministry, e-commerce, and SaaS blueprints.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id} className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="indigo">{t.category}</Badge>
                <div className="flex gap-2">
                  <Badge>{t.aspect_ratio}</Badge>
                  <Badge>{t.duration_seconds}s</Badge>
                  {t.is_premium && <Badge variant="warning">Pro</Badge>}
                </div>
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">{t.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{t.description}</p>
            </div>
            <Button className="mt-6 w-full" variant="secondary" onClick={() => handleUseTemplate(t)}>
              Use Template <ArrowRight className="h-4 w-4" />
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
