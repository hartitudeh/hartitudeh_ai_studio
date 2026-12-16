'use client';

import React, { useState } from 'react';
import { Loader2, ShoppingBag } from 'lucide-react';
import {
  ASPECT_RATIOS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_STYLES,
  type AspectRatio,
  type VideoStyle,
} from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function ProductAdsPage() {
  const [productImageUrl, setProductImageUrl] = useState('');
  const [productName, setProductName] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [advertisingStyle, setAdvertisingStyle] = useState<VideoStyle>('product_showcase');
  const [targetAudience, setTargetAudience] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(20);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  async function handleProductUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('assetType', 'image');
    const res = await fetch('/api/v1/media/upload', { method: 'POST', body: fd });
    const json = await res.json();
    if (res.ok) setProductImageUrl(json.data.asset.public_url);
    else setError(json.error?.message || 'Upload failed.');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/product-ads/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productImageUrl,
          productName,
          productDescription,
          advertisingStyle,
          targetAudience,
          durationSeconds,
          aspectRatio,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Product ad generation failed.');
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
          <ShoppingBag className="h-6 w-6 text-indigo-600" /> Product Advertisement Generator
        </h1>
        <p className="text-sm text-slate-600">
          Turn a single product photograph into a scripted, voiced, and edited promotional video.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upload Product Photo</label>
              <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProductUpload} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Or Product Image URL</label>
              <Input
                type="url"
                required
                value={productImageUrl}
                onChange={(e) => setProductImageUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              required
              placeholder="Product Name (e.g. Zuri Shea Glow Serum)"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            />
            <Input
              required
              placeholder="Target Audience (e.g. Young professionals in Lagos & London)"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
            />
          </div>

          <Textarea
            rows={4}
            required
            placeholder="Describe key benefits, pricing/offer, and call to action..."
            value={productDescription}
            onChange={(e) => setProductDescription(e.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Select value={advertisingStyle} onChange={(e) => setAdvertisingStyle(e.target.value as VideoStyle)}>
              {VIDEO_STYLES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Select>
            <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </Select>
            <Select value={durationSeconds} onChange={(e) => setDurationSeconds(Number(e.target.value))}>
              {VIDEO_DURATION_OPTIONS.map((d) => (
                <option key={d.seconds} value={d.seconds}>{d.label}</option>
              ))}
            </Select>
          </div>

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Product Advertisement
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
