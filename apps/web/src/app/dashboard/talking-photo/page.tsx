'use client';

import React, { useState } from 'react';
import { Loader2, ShieldCheck, UserCheck } from 'lucide-react';
import { JobStatusCard } from '@/components/job-status-card';
import { Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

export default function TalkingPhotoPage() {
  const [photoUrl, setPhotoUrl] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [language, setLanguage] = useState('en');
  const [speakingStyle, setSpeakingStyle] = useState('professional');
  const [consentAttested, setConsentAttested] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('assetType', 'image');
    const res = await fetch('/api/v1/media/upload', { method: 'POST', body: fd });
    const json = await res.json();
    if (res.ok) setPhotoUrl(json.data.asset.public_url);
    else setError(json.error?.message || 'Photo upload failed.');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/talking-photo/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoUrl,
          scriptText: scriptText || undefined,
          audioUrl: audioUrl || undefined,
          language,
          speakingStyle,
          consentAttested,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Talking photo generation failed.');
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
          <UserCheck className="h-6 w-6 text-indigo-600" /> Talking Photo Generator
        </h1>
        <p className="text-sm text-slate-600">
          Upload an authorised photograph and animate realistic lip-synchronised speech via D-ID / HeyGen.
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Upload Photograph</label>
              <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Or Portrait URL</label>
              <Input
                type="url"
                required
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Speaking Script</label>
            <Textarea
              rows={4}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder="Hello! Welcome to Hartitudeh Tech..."
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Or Recorded Audio URL (optional)</label>
              <Input
                type="url"
                value={audioUrl}
                onChange={(e) => setAudioUrl(e.target.value)}
                placeholder="https://.../voice.mp3"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Language</label>
              <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="en">English</option>
                <option value="fr">French</option>
                <option value="es">Spanish</option>
                <option value="yo">Yoruba</option>
                <option value="ig">Igbo</option>
                <option value="ha">Hausa</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Speaking Style</label>
              <Select value={speakingStyle} onChange={(e) => setSpeakingStyle(e.target.value)}>
                <option value="professional">Professional Presenter</option>
                <option value="friendly">Warm &amp; Friendly</option>
                <option value="excited">Energetic Promotional</option>
              </Select>
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAttested}
              onChange={(e) => setConsentAttested(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-indigo-600"
              required
            />
            <span>
              <strong className="flex items-center gap-1 text-amber-800">
                <ShieldCheck className="h-4 w-4" /> Mandatory Consent Verification
              </strong>
              I confirm that I own or have documented authorization from the person in this photograph to generate synthetic speech and video, and I will not use it for impersonation or deception.
            </span>
          </label>

          <Button type="submit" disabled={submitting || !consentAttested}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Talking Photo
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
