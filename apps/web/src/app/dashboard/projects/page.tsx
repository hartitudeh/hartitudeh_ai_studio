'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';

interface ProjectRow {
  id: string;
  title: string;
  description: string;
  project_type: string;
  status: string;
  aspect_ratio: string;
  scene_count: number;
  updated_at: string;
}

export default function MyProjectsPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);

  async function load() {
    const res = await fetch('/api/v1/projects');
    const json = await res.json();
    if (res.ok) setProjects(json.data.projects);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/v1/projects/${id}`, { method: 'DELETE' });
    if (res.ok) setProjects((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FolderKanban className="h-6 w-6 text-indigo-600" /> My Projects
          </h1>
          <p className="text-sm text-slate-600">Reopen, edit, render, or manage your saved video projects.</p>
        </div>
        <Link href="/dashboard/create">
          <Button>
            <Plus className="h-4 w-4" /> New Project
          </Button>
        </Link>
      </div>

      {projects.length === 0 ? (
        <Card className="text-center py-12 text-slate-500 text-sm">
          You have not created any projects yet.
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={p.status === 'completed' ? 'success' : 'indigo'}>{p.status}</Badge>
                  <span className="text-xs text-slate-500">{p.aspect_ratio}</span>
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900 truncate">{p.title}</h2>
                <p className="mt-1 text-xs text-slate-600 line-clamp-2">{p.description}</p>
                <div className="mt-3 text-xs text-slate-500 capitalize">
                  {p.project_type.replace(/_/g, ' ')} · {p.scene_count} scenes
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2">
                <Link href={`/dashboard/projects/${p.id}`} className="flex-1">
                  <Button variant="secondary" size="sm" className="w-full">
                    Open Workspace
                  </Button>
                </Link>
                <Button variant="danger" size="sm" onClick={() => handleDelete(p.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
