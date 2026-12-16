'use client';

import React, { useEffect, useState } from 'react';
import { Library, Trash2, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';

interface MediaAssetRow {
  id: string;
  asset_type: string;
  source: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  public_url: string;
  created_at: string;
}

export default function MediaLibraryPage() {
  const [assets, setAssets] = useState<MediaAssetRow[]>([]);
  const [filter, setFilter] = useState('');
  const [uploadType, setUploadType] = useState('image');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadAssets(typeFilter = filter) {
    const q = typeFilter ? `?type=${encodeURIComponent(typeFilter)}` : '';
    const res = await fetch(`/api/v1/media${q}`);
    const json = await res.json();
    if (res.ok) setAssets(json.data.assets);
  }

  useEffect(() => {
    loadAssets(filter).catch(() => undefined);
  }, [filter]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetType', uploadType);
      const res = await fetch('/api/v1/media/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || 'Upload failed.');
        return;
      }
      await loadAssets();
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/v1/media/${id}`, { method: 'DELETE' });
    if (res.ok) setAssets((prev) => prev.filter((a) => a.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Library className="h-6 w-6 text-indigo-600" /> Media Library
          </h1>
          <p className="text-sm text-slate-600">
            Securely stored videos, images, and audio assets for your studio projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-40">
            <option value="">All Assets</option>
            <option value="video">Videos</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="logo">Logos</option>
          </Select>
          <Select value={uploadType} onChange={(e) => setUploadType(e.target.value)} className="w-36">
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="logo">Logo</option>
          </Select>
          <label className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 cursor-pointer">
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading...' : 'Upload Asset'}
            <Input type="file" className="hidden" onChange={handleUpload} />
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {assets.map((asset) => (
          <Card key={asset.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant="indigo">{asset.asset_type}</Badge>
              <Badge>{asset.source}</Badge>
            </div>
            {asset.asset_type === 'image' || asset.asset_type === 'logo' ? (
              <img src={asset.public_url} alt={asset.file_name} className="h-40 w-full object-cover rounded-lg border border-slate-200 bg-slate-100" />
            ) : asset.asset_type === 'video' ? (
              <video controls src={asset.public_url} className="h-40 w-full rounded-lg border border-slate-200 bg-slate-950" />
            ) : (
              <audio controls src={asset.public_url} className="w-full" />
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 truncate">{asset.file_name}</span>
              <Button size="sm" variant="danger" onClick={() => handleDelete(asset.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
