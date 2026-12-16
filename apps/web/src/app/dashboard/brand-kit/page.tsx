'use client';

import React, { useEffect, useState } from 'react';
import { Palette, Plus } from 'lucide-react';
import { Button, Card, Input, Textarea } from '@/components/ui/primitives';

interface BrandKitRow {
  id: string;
  name: string;
  logo_url?: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  font_family: string;
  tagline?: string;
}

export default function BrandKitPage() {
  const [kits, setKits] = useState<BrandKitRow[]>([]);
  const [name, setName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#6366F1');
  const [secondaryColor, setSecondaryColor] = useState('#0F172A');
  const [accentColor, setAccentColor] = useState('#F59E0B');
  const [tagline, setTagline] = useState('');
  const [brandVoice, setBrandVoice] = useState('');

  async function load() {
    const res = await fetch('/api/v1/brand-kits');
    const json = await res.json();
    if (res.ok) setKits(json.data.brandKits);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/v1/brand-kits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, primaryColor, secondaryColor, accentColor, tagline, brandVoice }),
    });
    if (res.ok) {
      setName('');
      setTagline('');
      setBrandVoice('');
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Palette className="h-6 w-6 text-indigo-600" /> Brand Kit
        </h1>
        <p className="text-sm text-slate-600">
          Store brand colors, logos, taglines, and tone of voice for consistent AI Director campaigns.
        </p>
      </div>

      <Card>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input required placeholder="Brand Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-xs font-medium text-slate-600">
              Primary Color
              <Input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="mt-1 h-10 p-1" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Secondary Color
              <Input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="mt-1 h-10 p-1" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Accent Color
              <Input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="mt-1 h-10 p-1" />
            </label>
          </div>
          <Textarea
            rows={2}
            placeholder="Brand voice guidelines (e.g. Bold, luxury editorial, confident)"
            value={brandVoice}
            onChange={(e) => setBrandVoice(e.target.value)}
          />
          <Button type="submit">
            <Plus className="h-4 w-4" /> Save Brand Kit
          </Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {kits.map((k) => (
          <Card key={k.id}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">{k.name}</h2>
              <div className="flex gap-1.5">
                <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: k.primary_color }} />
                <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: k.secondary_color }} />
                <span className="h-5 w-5 rounded-full border border-slate-300" style={{ backgroundColor: k.accent_color }} />
              </div>
            </div>
            {k.tagline && <p className="mt-2 text-xs text-slate-600">{k.tagline}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
