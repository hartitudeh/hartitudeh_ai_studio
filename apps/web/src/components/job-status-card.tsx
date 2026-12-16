'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, XCircle } from 'lucide-react';
import { Badge, Button, Card } from './ui/primitives';

export interface GenerationJobDTO {
  id: string;
  job_type: string;
  status: string;
  progress: number;
  reserved_credits: number;
  error_message?: string | null;
  output_payload?: {
    videoUrl?: string;
    audioUrl?: string;
    imageUrl?: string;
  };
}

export function JobStatusCard({
  jobId,
  onComplete,
}: {
  jobId: string;
  onComplete?: (job: GenerationJobDTO) => void;
}) {
  const [job, setJob] = useState<GenerationJobDTO | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const res = await fetch(`/api/v1/videos/jobs/${jobId}`);
        if (!res.ok) return;
        const json = await res.json();
        const data = json.data?.job as GenerationJobDTO | undefined;
        if (active && data) {
          setJob(data);
          if (data.status === 'completed') {
            onComplete?.(data);
            return;
          }
          if (data.status === 'failed' || data.status === 'cancelled') {
            return;
          }
        }
      } catch {
        // retry next tick
      }
      if (active) {
        timer = setTimeout(poll, 3000);
      }
    }

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [jobId, onComplete]);

  async function handleCancel() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/v1/videos/jobs/${jobId}/cancel`, { method: 'POST' });
      if (res.ok) {
        const json = await res.json();
        setJob(json.data.job);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (!job) {
    return (
      <Card className="flex items-center gap-3 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        Connecting to generation worker...
      </Card>
    );
  }

  const videoUrl = job.output_payload?.videoUrl;
  const audioUrl = job.output_payload?.audioUrl;
  const imageUrl = job.output_payload?.imageUrl;

  return (
    <Card className="border-indigo-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {job.status === 'completed' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : job.status === 'failed' || job.status === 'cancelled' ? (
            <AlertCircle className="h-5 w-5 text-rose-600" />
          ) : (
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          )}
          <span className="font-semibold text-slate-900 capitalize">
            {job.job_type.replace(/_/g, ' ')}
          </span>
          <Badge
            variant={
              job.status === 'completed'
                ? 'success'
                : job.status === 'failed'
                ? 'danger'
                : 'indigo'
            }
          >
            {job.status} · {job.progress}%
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {job.reserved_credits > 0 ? (
            <span className="text-xs text-slate-500">Reserved: {job.reserved_credits} credits</span>
          ) : (
            <Badge variant="success">Free ($0)</Badge>
          )}
          {!['completed', 'failed', 'cancelled'].includes(job.status) && (
            <Button size="sm" variant="outline" disabled={cancelling} onClick={handleCancel}>
              <XCircle className="h-3.5 w-3.5" />
              Cancel &amp; Refund
            </Button>
          )}
        </div>
      </div>

      {/* Real backend progress bar */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-500"
          style={{ width: `${job.progress}%` }}
        />
      </div>

      {job.error_message && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {job.error_message}
        </div>
      )}

      {videoUrl && (
        <div className="mt-5 space-y-3">
          <video controls src={videoUrl} className="w-full rounded-xl border border-slate-200 bg-slate-950 max-h-[420px]" />
          <a href={videoUrl} download target="_blank" rel="noreferrer">
            <Button size="sm">
              <Download className="h-4 w-4" /> Download MP4
            </Button>
          </a>
        </div>
      )}

      {audioUrl && (
        <div className="mt-5 space-y-3">
          <audio controls src={audioUrl} className="w-full" />
          <a href={audioUrl} download target="_blank" rel="noreferrer">
            <Button size="sm">
              <Download className="h-4 w-4" /> Download Audio
            </Button>
          </a>
        </div>
      )}

      {imageUrl && (
        <div className="mt-5 space-y-3">
          <img src={imageUrl} alt="Generated asset" className="rounded-xl border border-slate-200 max-h-[420px]" />
          <a href={imageUrl} download target="_blank" rel="noreferrer">
            <Button size="sm">
              <Download className="h-4 w-4" /> Download Image
            </Button>
          </a>
        </div>
      )}
    </Card>
  );
}
