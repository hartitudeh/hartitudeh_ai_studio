'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Trash2,
  Type,
  Wand2,
} from 'lucide-react';
import { JobStatusCard } from '@/components/job-status-card';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';

interface ProjectOption {
  id: string;
  title: string;
  aspect_ratio: string;
  final_video_url?: string | null;
}

interface EditorScene {
  id: string;
  scene_number: number;
  title: string;
  voiceover_text: string;
  duration_seconds: number;
  transition_type: string;
  video_url?: string | null;
  audio_url?: string | null;
}

export default function VideoEditorPage() {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectDetail, setProjectDetail] = useState<ProjectOption | null>(null);
  const [scenes, setScenes] = useState<EditorScene[]>([]);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);

  const [resolution, setResolution] = useState<'720p' | '1080p' | '4k'>('1080p');
  const [includeCaptions, setIncludeCaptions] = useState(true);
  const [backgroundMusicUrl, setBackgroundMusicUrl] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.25);
  const [voiceVolume, setVoiceVolume] = useState(1.0);
  const [logoUrl, setLogoUrl] = useState('');

  const [rendering, setRendering] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/projects')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data?.projects) {
          setProjects(j.data.projects);
          if (j.data.projects[0]) setSelectedProjectId(j.data.projects[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    fetch(`/api/v1/projects/${selectedProjectId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) {
          setProjectDetail(j.data.project);
          setScenes(j.data.scenes ?? []);
          setActiveSceneIndex(0);
        }
      })
      .catch(() => undefined);
  }, [selectedProjectId]);

  const activeScene = scenes[activeSceneIndex];
  const previewVideoUrl = activeScene?.video_url || projectDetail?.final_video_url || null;

  async function moveScene(idx: number, delta: -1 | 1) {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    const copy = [...scenes];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reindexed = copy.map((s, i) => ({ ...s, scene_number: i + 1 }));
    setScenes(reindexed);
    await Promise.all(
      reindexed.map((s) =>
        fetch(`/api/v1/scenes/${s.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sceneNumber: s.scene_number }),
        })
      )
    );
  }

  async function handleUpdateScene(scene: EditorScene) {
    await fetch(`/api/v1/scenes/${scene.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        durationSeconds: Number(scene.duration_seconds),
        voiceoverText: scene.voiceover_text,
        transitionType: scene.transition_type,
      }),
    });
  }

  async function handleDeleteScene(sceneId: string) {
    const res = await fetch(`/api/v1/scenes/${sceneId}`, { method: 'DELETE' });
    if (res.ok) setScenes((prev) => prev.filter((s) => s.id !== sceneId));
  }

  async function handleReplaceScene(sceneId: string) {
    const res = await fetch(`/api/v1/scenes/${sceneId}/regenerate`, { method: 'POST' });
    const json = await res.json();
    if (res.ok) setJobId(json.data.job.id);
    else setError(json.error?.message || 'Could not regenerate scene.');
  }

  async function handleRenderExport() {
    if (!selectedProjectId) return;
    setRendering(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: selectedProjectId,
          format: 'mp4',
          resolution,
          includeCaptions,
          backgroundMusicUrl: backgroundMusicUrl || undefined,
          musicVolume,
          voiceVolume,
          logoUrl: logoUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Render export failed.');
        return;
      }
      setJobId(json.data.job.id);
    } finally {
      setRendering(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Wand2 className="h-6 w-6 text-indigo-600" /> AI Video Editor
          </h1>
          <p className="text-sm text-slate-600">
            Scene-level timeline editor powered by Remotion &amp; FFmpeg.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-64"
          >
            {projects.length === 0 && <option value="">No projects available</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </Select>
          <Button onClick={handleRenderExport} disabled={rendering || !selectedProjectId}>
            {rendering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Export MP4
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Main Editor Workspace: Preview Window + Export Settings */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Preview Monitor {activeScene ? `· Scene ${activeScene.scene_number}` : ''}
            </span>
            {projectDetail?.aspect_ratio && <Badge>{projectDetail.aspect_ratio}</Badge>}
          </div>

          <div className="aspect-video w-full rounded-xl border border-slate-200 bg-slate-950 flex items-center justify-center overflow-hidden">
            {previewVideoUrl ? (
              <video key={previewVideoUrl} controls src={previewVideoUrl} className="h-full w-full object-contain" />
            ) : (
              <div className="text-center text-slate-400 text-sm px-6">
                <Film className="h-10 w-10 mx-auto mb-2 opacity-50" />
                Select a generated scene or produce a project first to preview video playback.
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
            Audio, Overlays &amp; Export Settings
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Export Resolution</label>
            <Select value={resolution} onChange={(e) => setResolution(e.target.value as '720p' | '1080p' | '4k')}>
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
              <option value="4k">4K Ultra HD</option>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Background Music URL</label>
            <Input
              type="url"
              placeholder="https://.../music.mp3"
              value={backgroundMusicUrl}
              onChange={(e) => setBackgroundMusicUrl(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Voice Vol ({voiceVolume}x)</label>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={voiceVolume}
                onChange={(e) => setVoiceVolume(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Music Vol ({musicVolume}x)</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Brand Logo Overlay URL</label>
            <Input
              type="url"
              placeholder="https://.../logo.png"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCaptions}
              onChange={(e) => setIncludeCaptions(e.target.checked)}
              className="accent-indigo-600"
            />
            Burn Subtitles / Captions into Final Video
          </label>
        </Card>
      </div>

      {/* Multi-Track Scene Timeline (Video Track, Audio Track, Text/Caption Track) */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
            Multi-Track Scene Timeline ({scenes.length} Scenes)
          </h2>
          <span className="text-xs text-slate-500">
            Total Duration: {scenes.reduce((a, s) => a + Number(s.duration_seconds), 0)}s
          </span>
        </div>

        {scenes.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            This project has no storyboard scenes yet.
          </p>
        ) : (
          <div className="space-y-3">
            {scenes.map((scene, idx) => (
              <div
                key={scene.id}
                onClick={() => setActiveSceneIndex(idx)}
                className={`rounded-xl border p-4 transition-all cursor-pointer ${
                  idx === activeSceneIndex
                    ? 'border-indigo-400 bg-indigo-50/70'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="indigo">#{scene.scene_number}</Badge>
                    <span className="text-sm font-semibold text-slate-900">{scene.title}</span>
                    <Badge>{scene.duration_seconds}s</Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => moveScene(idx, -1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => moveScene(idx, 1)}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleReplaceScene(scene.id)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Replace
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleDeleteScene(scene.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Video / Audio / Text Track Indicators */}
                <div className="mt-3 grid gap-2 md:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center gap-2 text-slate-700">
                    <Play className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Video Track: {scene.video_url ? 'Clip Ready' : 'Pending'}</span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center gap-2 text-slate-700">
                    <Music className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Audio Track: {scene.audio_url ? 'Narration Synced' : 'Pending'}</span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center gap-2 text-slate-700 truncate">
                    <Type className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span className="truncate">Caption: {scene.voiceover_text || 'None'}</span>
                  </div>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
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
                    onBlur={() => handleUpdateScene(scenes[idx])}
                  />
                  <Select
                    value={scene.transition_type}
                    onChange={(e) => {
                      const next = [...scenes];
                      next[idx] = { ...scene, transition_type: e.target.value };
                      setScenes(next);
                      handleUpdateScene(next[idx]);
                    }}
                  >
                    <option value="fade">Fade Transition</option>
                    <option value="cut">Hard Cut</option>
                    <option value="dissolve">Cross Dissolve</option>
                    <option value="slide">Slide</option>
                    <option value="zoom">Zoom</option>
                  </Select>
                  <Input
                    value={scene.voiceover_text}
                    onChange={(e) => {
                      const next = [...scenes];
                      next[idx] = { ...scene, voiceover_text: e.target.value };
                      setScenes(next);
                    }}
                    onBlur={() => handleUpdateScene(scenes[idx])}
                    placeholder="Text / Subtitle overlay..."
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {jobId && <JobStatusCard jobId={jobId} />}
    </div>
  );
}
