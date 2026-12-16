'use client';

import React, { useState } from 'react';
import { Bot, Clapperboard, Loader2, Play, RefreshCw, Send } from 'lucide-react';
import {
  ASPECT_RATIOS,
  VIDEO_DURATION_OPTIONS,
  VIDEO_STYLES,
  type AspectRatio,
  type DirectorPlanResult,
  type VideoStyle,
} from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

interface SceneRecord {
  id: string;
  scene_number: number;
  title: string;
  description: string;
  visual_prompt: string;
  voiceover_text: string;
  duration_seconds: number;
}

export default function AiDirectorPage() {
  const [prompt, setPrompt] = useState(
    'Create a 30-second promotional video for a luxury fashion brand. Show models wearing tailored outfits, cinematic transitions, energetic music, and a polished female voiceover.'
  );
  const [durationSeconds, setDurationSeconds] = useState(30);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [style, setStyle] = useState<VideoStyle>('cinematic');
  const [videoModelSlug, setVideoModelSlug] = useState('hartitudeh-free-studio');

  const [planning, setPlanning] = useState(false);
  const [refining, setRefining] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [projectId, setProjectId] = useState<string | null>(null);
  const [plan, setPlan] = useState<DirectorPlanResult | null>(null);
  const [scenes, setScenes] = useState<SceneRecord[]>([]);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  async function handlePlan(e: React.FormEvent) {
    e.preventDefault();
    setPlanning(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/director/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, durationSeconds, aspectRatio, style }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Failed to generate production plan.');
        return;
      }
      setProjectId(json.data.project.id);
      setPlan(json.data.plan);
      setScenes(json.data.scenes);
    } catch {
      setError('Network error while contacting AI Video Director.');
    } finally {
      setPlanning(false);
    }
  }

  async function handleRefine(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !refineInstruction.trim()) return;
    setRefining(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/director/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, instruction: refineInstruction }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Refinement failed.');
        return;
      }
      setPlan(json.data.plan);
      setScenes(json.data.scenes);
      setRefineInstruction('');
    } catch {
      setError('Network error while refining project.');
    } finally {
      setRefining(false);
    }
  }

  async function handleGenerateVideo() {
    if (!projectId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/director/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, videoModelSlug, resolution: '1080p', includeCaptions: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Could not start production.');
        return;
      }
      setActiveJobId(json.data.job.id);
    } catch {
      setError('Network error starting generation.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleRegenerateSingleScene(sceneId: string) {
    setError(null);
    const res = await fetch(`/api/v1/scenes/${sceneId}/regenerate`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error?.message || 'Scene regeneration failed.');
      return;
    }
    setActiveJobId(json.data.job.id);
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="indigo">Flagship Module</Badge>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Bot className="h-6 w-6 text-indigo-600" /> AI Video Director
        </h1>
        <p className="text-sm text-slate-600">
          Describe your video goal in plain English. The Director handles concept, script, scene breakdown, conversational edits, and full production.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={handlePlan} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
              Creative Brief
            </label>
            <Textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the video you want to create..."
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Duration (max 5 min)</label>
              <Select
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(Number(e.target.value))}
              >
                {VIDEO_DURATION_OPTIONS.map((d) => (
                  <option key={d.seconds} value={d.seconds}>{d.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Aspect Ratio</label>
              <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
                {ASPECT_RATIOS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Style</label>
              <Select value={style} onChange={(e) => setStyle(e.target.value as VideoStyle)}>
                {VIDEO_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Video Engine</label>
              <Select value={videoModelSlug} onChange={(e) => setVideoModelSlug(e.target.value)}>
                <option value="hartitudeh-free-studio">Hartitudeh Free Marketing Engine ($0)</option>
                <option value="fal-kling-v2-t2v">Kling 2.1 Master (External fal.ai)</option>
                <option value="fal-veo-3">Google Veo 3 (External fal.ai)</option>
                <option value="runway-gen4-turbo">Runway Gen-4 Turbo (External)</option>
              </Select>
            </div>
          </div>

          <Button type="submit" disabled={planning}>
            {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
            Generate Production Plan &amp; Storyboard
          </Button>
        </form>
      </Card>

      {plan && (
        <div className="space-y-6">
          <Card className="border-indigo-200">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{plan.title}</h2>
                <p className="mt-1 text-xs font-medium text-indigo-600">
                  {plan.videoType} · Audience: {plan.targetAudience} · Music: {plan.musicMood}
                </p>
                <p className="mt-3 text-sm text-slate-600">{plan.advertisingConcept}</p>
              </div>
              <Button onClick={handleGenerateVideo} disabled={generating}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Produce Full Video
              </Button>
            </div>

            {/* Conversational Context Refinement */}
            <form onSubmit={handleRefine} className="mt-6 flex gap-2 border-t border-slate-200 pt-4">
              <Input
                value={refineInstruction}
                onChange={(e) => setRefineInstruction(e.target.value)}
                placeholder='Conversational instruction (e.g. "Change scene 3 and make it more cinematic")'
              />
              <Button type="submit" variant="secondary" disabled={refining}>
                {refining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Refine
              </Button>
            </form>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {scenes.map((scene) => (
              <Card key={scene.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge variant="indigo">Scene {scene.scene_number} · {scene.duration_seconds}s</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRegenerateSingleScene(scene.id)}
                  >
                    <RefreshCw className="h-3 w-3" /> Regenerate Scene
                  </Button>
                </div>
                <h3 className="font-semibold text-slate-900">{scene.title}</h3>
                <p className="text-xs text-slate-600">{scene.description}</p>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                  <strong className="text-indigo-600">Visual Prompt:</strong> {scene.visual_prompt}
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                  <strong className="text-emerald-700">Voiceover:</strong> {scene.voiceover_text}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {activeJobId && <JobStatusCard jobId={activeJobId} />}
    </div>
  );
}
