'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Mic } from 'lucide-react';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Select, Textarea } from '@/components/ui/primitives';

interface VoiceRow {
  id: string;
  name: string;
  gender: string;
  accent: string;
  language: string;
  style: string;
}

export default function VoiceStudioPage() {
  const [voices, setVoices] = useState<VoiceRow[]>([]);
  const [configured, setConfigured] = useState(false);
  const [voiceProfileId, setVoiceProfileId] = useState('');
  const [text, setText] = useState('');
  const [style, setStyle] = useState('commercial');
  const [speakingSpeed, setSpeakingSpeed] = useState(1.0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/voices')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) {
          setConfigured(Boolean(j.data.configured));
          setVoices(j.data.voices ?? []);
          if (j.data.voices?.[0]) setVoiceProfileId(j.data.voices[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/voices/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voiceProfileId: voiceProfileId || undefined,
          text,
          style,
          speakingSpeed,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Voice generation failed.');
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
            <Mic className="h-6 w-6 text-indigo-600" /> AI Voice Studio
          </h1>
          <p className="text-sm text-slate-600">
            Generate realistic studio narration and save directly to your Media Library.
          </p>
        </div>
        <Badge variant="success">
          {configured ? 'Free Neural Voices Ready' : 'Loading Voices'}
        </Badge>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Voice Profile</label>
              <Select value={voiceProfileId} onChange={(e) => setVoiceProfileId(e.target.value)}>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.gender} · {v.accent})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Delivery Style</label>
              <Select value={style} onChange={(e) => setStyle(e.target.value)}>
                <option value="commercial">Commercial Promo</option>
                <option value="narration">Documentary Narration</option>
                <option value="conversational">Conversational</option>
                <option value="energetic">Energetic Ad</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Speaking Speed ({speakingSpeed}x)</label>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={speakingSpeed}
                onChange={(e) => setSpeakingSpeed(Number(e.target.value))}
                className="w-full mt-2 accent-indigo-600"
              />
            </div>
          </div>

          <Textarea
            rows={5}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter the voiceover script you want to synthesize..."
          />

          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Generate Voiceover
          </Button>
        </form>
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
