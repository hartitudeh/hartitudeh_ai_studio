'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Video } from 'lucide-react';
import {
  ASPECT_RATIOS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_STYLES,
  type AspectRatio,
  type VideoResolution,
  type VideoStyle,
} from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function TextToVideoPage() {
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [style, setStyle] = useState<VideoStyle>('cinematic');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [durationSeconds, setDurationSeconds] = useState(15);
  const [resolution, setResolution] = useState<VideoResolution>('1080p');
  const [modelSlug, setModelSlug] = useState('hartitudeh-free-studio');
  const [providerVoiceId, setProviderVoiceId] = useState('en-NG-EzinneNeural');
  const [presenterVideoUrl, setPresenterVideoUrl] = useState<string>('');
  const [usePresenterAudio, setUsePresenterAudio] = useState(false);
  const [uploadingPresenter, setUploadingPresenter] = useState(false);

  const [estimatedCredits, setEstimatedCredits] = useState<number>(23);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/pricing/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobType: 'text_to_video',
        modelSlug,
        durationSeconds,
        resolution,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data?.pricing?.estimatedCredits) {
          setEstimatedCredits(j.data.pricing.estimatedCredits);
        }
      })
      .catch(() => undefined);
  }, [modelSlug, durationSeconds, resolution]);

  async function handlePresenterUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPresenter(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('assetType', 'video');
      const res = await fetch('/api/v1/media/upload', { method: 'POST', body: form });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Presenter clip upload failed.');
        return;
      }
      setPresenterVideoUrl(json.data.asset.public_url);
    } catch {
      setError('Failed to upload presenter video.');
    } finally {
      setUploadingPresenter(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/videos/text-to-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          negativePrompt: negativePrompt || undefined,
          style,
          aspectRatio,
          durationSeconds,
          resolution,
          modelSlug,
          providerVoiceId,
          presenterVideoUrl: presenterVideoUrl || undefined,
          usePresenterAudio: presenterVideoUrl ? usePresenterAudio : undefined,
          includeCaptions: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Generation request failed.');
        return;
      }
      setJobId(json.data.job.id);
    } catch {
      setError('Network error submitting generation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Video className="h-6 w-6 text-indigo-600" /> Text-to-Video Generator
          </h1>
          <p className="text-sm text-slate-600">
            Generate multi-scene marketing videos with B-roll, neural voiceover, and captions for $0 — or connect external models.
          </p>
        </div>
        <Badge variant="success">Free Studio · Unlimited ($0)</Badge>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Video Prompt</label>
            <Textarea
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="A sweeping drone shot over Victoria Island Lagos at golden sunset, warm cinematic lighting, 35mm anamorphic lens..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Negative Prompt (optional, where supported)
            </label>
            <Input
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="blurry, distorted faces, watermark, low resolution"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">AI Model</label>
              <Select value={modelSlug} onChange={(e) => setModelSlug(e.target.value)}>
                <option value="hartitudeh-free-studio">Hartitudeh Free Marketing Engine ($0)</option>
                <option value="fal-kling-v2-t2v">Kling 2.1 Master (External fal.ai)</option>
                <option value="fal-veo-3">Google Veo 3 (External fal.ai)</option>
                <option value="runway-gen4-turbo">Runway Gen-4 Turbo (External)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Voiceover Narrator (Free Neural)</label>
              <Select value={providerVoiceId} onChange={(e) => setProviderVoiceId(e.target.value)}>
                <option value="en-NG-EzinneNeural">Ezinne — Energetic Female (NG)</option>
                <option value="en-NG-AbeoNeural">Abeo — Confident Male (NG)</option>
                <option value="en-US-JennyNeural">Jenny — Commercial Female (US)</option>
                <option value="en-US-GuyNeural">Guy — Promo Male (US)</option>
                <option value="en-GB-SoniaNeural">Sonia — Polished British (UK)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Video Style</label>
              <Select value={style} onChange={(e) => setStyle(e.target.value as VideoStyle)}>
                {VIDEO_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Aspect Ratio</label>
              <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
                {ASPECT_RATIOS.map((r) => (
                  <option key={r.id} value={r.id}>{r.id}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Duration (max 5 min)</label>
              <Select value={durationSeconds} onChange={(e) => setDurationSeconds(Number(e.target.value))}>
                {VIDEO_DURATION_OPTIONS.map((d) => (
                  <option key={d.seconds} value={d.seconds}>{d.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Resolution</label>
              <Select value={resolution} onChange={(e) => setResolution(e.target.value as VideoResolution)}>
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </Select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Optional: Host / Presenter Talking Clip (Picture-in-Picture + Full-Screen Cuts)
                </p>
                <p className="text-xs text-slate-600">
                  Upload a talking video clip of yourself or a presenter. The engine cuts between full-screen host, Pixabay HD B-roll with corner PiP, numbered steps (01, 02...), and captions.
                </p>
              </div>
              {presenterVideoUrl && <Badge variant="success">Presenter Clip Ready</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={handlePresenterUpload}
                disabled={uploadingPresenter}
                className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-500 cursor-pointer"
              />
              {uploadingPresenter && <span className="text-xs text-indigo-600 font-medium">Uploading host video...</span>}
              {presenterVideoUrl && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePresenterAudio}
                    onChange={(e) => setUsePresenterAudio(e.target.checked)}
                    className="rounded border-slate-300 bg-white"
                  />
                  Use presenter&apos;s own spoken voice instead of AI narrator
                </label>
              )}
            </div>
          </div>

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Free Video
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
