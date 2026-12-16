'use client';

import React, { useEffect, useState } from 'react';
import { Clapperboard, Loader2 } from 'lucide-react';
import { ASPECT_RATIOS, type AspectRatio } from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

interface AvatarItem {
  avatarId: string;
  name: string;
  gender: string;
  previewImageUrl: string;
}

export default function AvatarsStudioPage() {
  const [avatars, setAvatars] = useState<AvatarItem[]>([]);
  const [configured, setConfigured] = useState(true);
  const [avatarId, setAvatarId] = useState('');
  const [voiceId, setVoiceId] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [backgroundColor, setBackgroundColor] = useState('#0F172A');
  const [presenterPosition, setPresenterPosition] = useState('center');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/avatars')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) {
          setConfigured(Boolean(j.data.configured));
          setAvatars(j.data.avatars ?? []);
          if (j.data.avatars?.[0]) setAvatarId(j.data.avatars[0].avatarId);
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/avatars/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          avatarId,
          voiceId,
          scriptText,
          aspectRatio,
          backgroundColor,
          presenterPosition,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Avatar generation failed.');
        return;
      }
      setJobId(json.data.job.id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Clapperboard className="h-6 w-6 text-indigo-600" /> AI Avatar Studio
          </h1>
          <p className="text-sm text-slate-600">
            Generate presenter-led videos with HeyGen virtual avatars.
          </p>
        </div>
        <Badge variant={configured ? 'success' : 'warning'}>
          {configured ? 'HeyGen Connected' : 'HEYGEN_API_KEY Not Set'}
        </Badge>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {avatars.length > 0 && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
          {avatars.slice(0, 12).map((a) => (
            <button
              key={a.avatarId}
              type="button"
              onClick={() => setAvatarId(a.avatarId)}
              className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                avatarId === a.avatarId ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {a.previewImageUrl && (
                <img src={a.previewImageUrl} alt={a.name} className="h-24 w-full object-cover rounded-lg mb-2" />
              )}
              <div className="text-xs font-medium text-slate-900 truncate">{a.name}</div>
              <div className="text-[10px] text-slate-500 capitalize">{a.gender}</div>
            </button>
          ))}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">HeyGen Avatar ID</label>
              <Input
                required
                value={avatarId}
                onChange={(e) => setAvatarId(e.target.value)}
                placeholder="Select from gallery or enter Avatar ID"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">HeyGen Voice ID</label>
              <Input
                required
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                placeholder="Enter HeyGen Voice ID"
              />
            </div>
          </div>

          <Textarea
            rows={4}
            required
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            placeholder="Enter the presenter script..."
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </Select>
            <Select value={presenterPosition} onChange={(e) => setPresenterPosition(e.target.value)}>
              <option value="center">Center Presenter</option>
              <option value="left">Left Split</option>
              <option value="right">Right Split</option>
              <option value="circle_overlay">Circle Overlay</option>
            </Select>
            <Input
              type="color"
              value={backgroundColor}
              onChange={(e) => setBackgroundColor(e.target.value)}
              title="Background Color"
            />
          </div>

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Avatar Video
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
