'use client';

import React, { useState } from 'react';
import { Image as ImageIcon, Loader2 } from 'lucide-react';
import { ASPECT_RATIOS, type AspectRatio } from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function ImageStudioPage() {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('text_to_image');
  const [sourceImageUrl, setSourceImageUrl] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [modelSlug, setModelSlug] = useState('free-flux');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mode,
          sourceImageUrl: sourceImageUrl || undefined,
          aspectRatio,
          modelSlug,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Image generation failed.');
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
          <ImageIcon className="h-6 w-6 text-indigo-600" /> AI Image Studio
        </h1>
        <p className="text-sm text-slate-600">
          Generate marketing graphics, product photography, and keyframes with FLUX.1 Pro or GPT Image 1.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Textarea
            rows={4}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Studio product shot of a luxury matte black skincare bottle on marble with warm sunlight..."
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="text_to_image">Text-to-Image</option>
              <option value="product_photography">Product Photography</option>
              <option value="image_to_image">Image-to-Image</option>
              <option value="background_replacement">Background Replacement</option>
            </Select>
            <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </Select>
            <Select value={modelSlug} onChange={(e) => setModelSlug(e.target.value)}>
              <option value="free-flux">Free FLUX AI Image ($0)</option>
              <option value="fal-flux-pro">FLUX.1 Pro (External fal.ai)</option>
              <option value="gpt-image-1">OpenAI GPT Image 1 (External)</option>
            </Select>
          </div>

          {(mode === 'image_to_image' || mode === 'background_replacement') && (
            <Input
              type="url"
              value={sourceImageUrl}
              onChange={(e) => setSourceImageUrl(e.target.value)}
              placeholder="Source Image URL (https://...)"
            />
          )}

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Image
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
