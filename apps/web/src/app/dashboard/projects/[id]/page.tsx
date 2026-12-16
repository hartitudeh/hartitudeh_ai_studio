'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Download, RefreshCw, Wand2 } from 'lucide-react';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card } from '@/components/ui/primitives';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    project: { id: string; title: string; description: string; status: string; final_video_url?: string };
    scenes: Array<{ id: string; scene_number: number; title: string; visual_prompt: string; voiceover_text: string; video_url?: string }>;
    jobs: Array<{ id: string; status: string; job_type: string }>;
  } | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/v1/projects/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) {
          setData(j.data);
          if (j.data.jobs?.[0] && !['completed', 'failed', 'cancelled'].includes(j.data.jobs[0].status)) {
            setActiveJobId(j.data.jobs[0].id);
          }
        }
      })
      .catch(() => undefined);
  }, [id]);

  async function handleRegenerateScene(sceneId: string) {
    const res = await fetch(`/api/v1/scenes/${sceneId}/regenerate`, { method: 'POST' });
    const json = await res.json();
    if (res.ok) setActiveJobId(json.data.job.id);
  }

  if (!data) {
    return <Card className="text-sm text-slate-600">Loading project...</Card>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant={data.project.status === 'completed' ? 'success' : 'indigo'}>
            {data.project.status}
          </Badge>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{data.project.title}</h1>
          <p className="text-sm text-slate-600">{data.project.description}</p>
        </div>
        <Link href="/dashboard/editor">
          <Button variant="secondary">
            <Wand2 className="h-4 w-4" /> Open in Video Editor
          </Button>
        </Link>
      </div>

      {activeJobId && <JobStatusCard jobId={activeJobId} />}

      {data.project.final_video_url && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Final Rendered Video</h2>
          <video controls src={data.project.final_video_url} className="w-full rounded-xl border border-slate-200 bg-slate-950 max-h-[440px]" />
          <a href={data.project.final_video_url} download target="_blank" rel="noreferrer">
            <Button size="sm">
              <Download className="h-4 w-4" /> Download MP4
            </Button>
          </a>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {data.scenes.map((scene) => (
          <Card key={scene.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant="indigo">Scene {scene.scene_number}</Badge>
              <Button size="sm" variant="outline" onClick={() => handleRegenerateScene(scene.id)}>
                <RefreshCw className="h-3.5 w-3.5" /> Regenerate Scene
              </Button>
            </div>
            <h3 className="font-semibold text-slate-900">{scene.title}</h3>
            <p className="text-xs text-slate-600">{scene.visual_prompt}</p>
            {scene.video_url && (
              <video controls src={scene.video_url} className="w-full rounded-lg border border-slate-200 bg-slate-950" />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
