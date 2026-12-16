'use client';

import React, { useState } from 'react';
import { Layers, Loader2, Play, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react';
import { ASPECT_RATIOS, VIDEO_STYLES, type AspectRatio, type VideoStyle } from '@hartitudeh/shared';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';

interface StoryboardScene {
  id: string;
  scene_number: number;
  title: string;
  description: string;
  visual_prompt: string;
  voiceover_text: string;
  duration_seconds: number;
}

export default function ScriptToVideoPage() {
  const [topic, setTopic] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [style, setStyle] = useState<VideoStyle>('commercial_advertising');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');

  const [writingScript, setWritingScript] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [projectId, setProjectId] = useState<string | null>(null);
  const [scenes, setScenes] = useState<StoryboardScene[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);

  async function handleAiWriteScript() {
    if (!topic.trim()) return;
    setWritingScript(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/scripts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, tone: 'persuasive', targetDurationSeconds: 30, language: 'en' }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Could not generate script.');
        return;
      }
      setScriptText(json.data.script);
    } finally {
      setWritingScript(false);
    }
  }

  async function handleBuildStoryboard(e: React.FormEvent) {
    e.preventDefault();
    setAnalysing(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/scripts/analyse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptText, style, aspectRatio }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Script analysis failed.');
        return;
      }
      setProjectId(json.data.project.id);
      setScenes(json.data.scenes);
    } finally {
      setAnalysing(false);
    }
  }

  async function handleSaveScene(scene: StoryboardScene) {
    setError(null);
    const res = await fetch(`/api/v1/scenes/${scene.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: scene.title,
        description: scene.description,
        visualPrompt: scene.visual_prompt,
        voiceoverText: scene.voiceover_text,
        durationSeconds: Number(scene.duration_seconds),
      }),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error?.message || 'Could not save scene.');
    }
  }

  async function handleDeleteScene(sceneId: string) {
    const res = await fetch(`/api/v1/scenes/${sceneId}`, { method: 'DELETE' });
    if (res.ok) {
      setScenes((prev) => prev.filter((s) => s.id !== sceneId));
    }
  }

  async function handleRegenerateScene(sceneId: string) {
    const res = await fetch(`/api/v1/scenes/${sceneId}/regenerate`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error?.message || 'Scene regeneration failed.');
      return;
    }
    setJobId(json.data.job.id);
  }

  async function handleApproveAndRender() {
    if (!projectId) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/storyboards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, style, aspectRatio }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Failed to launch storyboard generation.');
        return;
      }
      setJobId(json.data.job.id);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Layers className="h-6 w-6 text-indigo-600" /> Script-to-Video &amp; Storyboard
        </h1>
        <p className="text-sm text-slate-600">
          Write or paste a script, inspect every scene in an editable storyboard, and approve before video generation begins.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Optional: Enter a topic and let AI write the script..."
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="flex-1 min-w-[240px]"
          />
          <Button type="button" variant="secondary" disabled={writingScript} onClick={handleAiWriteScript}>
            {writingScript ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            AI Write Script
          </Button>
        </div>

        <form onSubmit={handleBuildStoryboard} className="space-y-4">
          <Textarea
            rows={6}
            required
            value={scriptText}
            onChange={(e) => setScriptText(e.target.value)}
            placeholder="Paste your marketing script here..."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select value={style} onChange={(e) => setStyle(e.target.value as VideoStyle)}>
              {VIDEO_STYLES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </Select>
            <Select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </Select>
          </div>
          <Button type="submit" disabled={analysing}>
            {analysing && <Loader2 className="h-4 w-4 animate-spin" />}
            Analyse Script &amp; Build Storyboard
          </Button>
        </form>
      </Card>

      {scenes.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Editable Storyboard ({scenes.length} Scenes)</h2>
            <Button onClick={handleApproveAndRender} disabled={generating}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Approve Storyboard &amp; Generate Video
            </Button>
          </div>

          <div className="space-y-4">
            {scenes.map((scene, idx) => (
              <Card key={scene.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="indigo">Scene {scene.scene_number}</Badge>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => handleSaveScene(scene)}>
                      <Save className="h-3.5 w-3.5" /> Save Edits
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleRegenerateScene(scene.id)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleDeleteScene(scene.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Input
                    value={scene.title}
                    onChange={(e) => {
                      const next = [...scenes];
                      next[idx] = { ...scene, title: e.target.value };
                      setScenes(next);
                    }}
                    placeholder="Scene title"
                  />
                  <Input
                    type="number"
                    min={2}
                    max={30}
                    value={scene.duration_seconds}
                    onChange={(e) => {
                      const next = [...scenes];
                      next[idx] = { ...scene, duration_seconds: Number(e.target.value) };
                      setScenes(next);
                    }}
                    placeholder="Duration (s)"
                  />
                </div>
                <Textarea
                  rows={2}
                  value={scene.visual_prompt}
                  onChange={(e) => {
                    const next = [...scenes];
                    next[idx] = { ...scene, visual_prompt: e.target.value };
                    setScenes(next);
                  }}
                  placeholder="Visual prompt"
                />
                <Textarea
                  rows={2}
                  value={scene.voiceover_text}
                  onChange={(e) => {
                    const next = [...scenes];
                    next[idx] = { ...scene, voiceover_text: e.target.value };
                    setScenes(next);
                  }}
                  placeholder="Voiceover narration"
                />
              </Card>
            ))}
          </div>
        </div>
      )}

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
