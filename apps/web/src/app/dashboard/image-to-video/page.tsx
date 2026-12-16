'use client';

import React, { useState } from 'react';
import { Film, Loader2 } from 'lucide-react';
import {
  ASPECT_RATIOS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_STYLES,
  type AspectRatio,
  type VideoStyle,
} from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function ImageToVideoPage() {
  const [imageUrl, setImageUrl] = useState('');
  const [motionPrompt, setMotionPrompt] = useState('');
  const [cameraMovement, setCameraMovement] = useState('dolly');
  const [animationStyle, setAnimationStyle] = useState<VideoStyle>('cinematic');
  const [durationSeconds, setDurationSeconds] = useState(15);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [modelSlug, setModelSlug] = useState('hartitudeh-free-studio');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetType', 'image');
      const res = await fetch('/api/v1/media/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Upload failed.');
        return;
      }
      setImageUrl(json.data.asset.public_url);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/videos/image-to-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl,
          motionPrompt,
          cameraMovement,
          animationStyle,
          durationSeconds,
          aspectRatio,
          modelSlug,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Image-to-video generation failed.');
        return;
      }
      setJobId(json.data.job.id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Film className="h-6 w-6 text-indigo-600" /> Image-to-Video Studio
        </h1>
        <p className="text-sm text-slate-600">
          Animate product photos, illustrations, or keyframe stills into smooth motion clips.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Upload Image (JPEG / PNG / WebP, max 15 MB)
              </label>
              <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileUpload} />
              {uploading && <p className="text-xs text-indigo-600 mt-1">Uploading...</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Or Image URL</label>
              <Input
                type="url"
                required
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          {imageUrl && (
            <img src={imageUrl} alt="Source preview" className="max-h-56 rounded-xl border border-slate-200" />
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Motion Prompt</label>
            <Textarea
              rows={3}
              required
              value={motionPrompt}
              onChange={(e) => setMotionPrompt(e.target.value)}
              placeholder="Slow cinematic dolly forward, soft ambient wind moving fabric, warm rim light..."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Select value={cameraMovement} onChange={(e) => setCameraMovement(e.target.value)}>
              <option value="dolly">Dolly Forward</option>
              <option value="pan_left">Pan Left</option>
              <option value="pan_right">Pan Right</option>
              <option value="zoom_in">Zoom In</option>
              <option value="zoom_out">Zoom Out</option>
              <option value="orbit">360 Orbit</option>
            </Select>
            <Select value={animationStyle} onChange={(e) => setAnimationStyle(e.target.value as VideoStyle)}>
              {VIDEO_STYLES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Select>
            <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>{r.id}</option>
              ))}
            </Select>
            <Select value={durationSeconds} onChange={(e) => setDurationSeconds(Number(e.target.value))}>
              {VIDEO_DURATION_OPTIONS.map((d) => (
                <option key={d.seconds} value={d.seconds}>{d.label}</option>
              ))}
            </Select>
            <Select value={modelSlug} onChange={(e) => setModelSlug(e.target.value)}>
              <option value="hartitudeh-free-studio">Hartitudeh Free Motion Engine ($0)</option>
              <option value="fal-kling-v2-i2v">Kling 2.1 I2V (External fal.ai)</option>
              <option value="runway-gen4-turbo">Runway Gen-4 Turbo (External)</option>
            </Select>
          </div>

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Animate Image
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
