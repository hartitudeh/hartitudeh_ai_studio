import React from 'react';
import Link from 'next/link';
import { Bot, Film, Image as ImageIcon, Layers, Mic, ShoppingBag, UserCheck, Video, Wand2 } from 'lucide-react';
import { Card } from '@/components/ui/primitives';

const WORKFLOWS = [
  { title: 'AI Video Director', desc: 'Start from a natural language idea and let AI orchestrate script, scenes, voice, and video.', href: '/dashboard/director', icon: Bot },
  { title: 'Text-to-Video', desc: 'Generate video directly from a written prompt using Veo 3, Kling 2.1, or Runway.', href: '/dashboard/text-to-video', icon: Video },
  { title: 'Script-to-Video', desc: 'Paste or generate a script, approve the storyboard, and render.', href: '/dashboard/script-to-video', icon: Layers },
  { title: 'Image-to-Video', desc: 'Upload a photograph or artwork and animate camera motion.', href: '/dashboard/image-to-video', icon: Film },
  { title: 'Talking Photo', desc: 'Make an authorised portrait speak with realistic lip sync.', href: '/dashboard/talking-photo', icon: UserCheck },
  { title: 'AI Avatar Studio', desc: 'Create presenter-led videos with HeyGen virtual avatars.', href: '/dashboard/avatars', icon: Mic },
  { title: 'Product Ad Generator', desc: 'Upload a product photograph and generate a commercial ad.', href: '/dashboard/product-ads', icon: ShoppingBag },
  { title: 'AI Image Studio', desc: 'Generate marketing visuals and product photography.', href: '/dashboard/images', icon: ImageIcon },
  { title: 'AI Video Editor', desc: 'Edit scene timelines, captions, music, and export MP4.', href: '/dashboard/editor', icon: Wand2 },
];

export default function CreateVideoHubPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Create Video</h1>
        <p className="text-sm text-slate-600">Choose how you want to start your next production.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WORKFLOWS.map((w) => (
          <Link key={w.href} href={w.href}>
            <Card className="h-full hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 mb-3">
                <w.icon className="h-5 w-5" />
              </div>
              <h2 className="font-semibold text-slate-900">{w.title}</h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{w.desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
