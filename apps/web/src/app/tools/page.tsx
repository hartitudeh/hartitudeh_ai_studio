import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Clapperboard,
  Image as ImageIcon,
  Layers,
  Mic,
  ShoppingBag,
  UserCheck,
  Video,
  Wand2,
} from 'lucide-react';
import { PublicFooter, PublicNavbar } from '@/components/public-chrome';
import { Badge, Button, Card } from '@/components/ui/primitives';

const TOOLS = [
  {
    id: 'director',
    title: 'AI Video Director',
    badge: 'Flagship',
    href: '/dashboard/director',
    icon: Bot,
    desc: 'Describe your video idea in plain language. Our AI Director plans the concept, writes the script, breaks down scenes, selects models, generates narration, and assembles the final MP4 while maintaining full project context.',
  },
  {
    id: 'text-to-video',
    title: 'AI Video Generator (Text & Image-to-Video)',
    badge: 'Veo 3 · Kling 2.1 · Runway Gen-4',
    href: '/dashboard/text-to-video',
    icon: Video,
    desc: 'Generate cinematic clips directly from prompts or animate uploaded photographs with camera movement controls, negative prompts, and 10 curated visual styles.',
  },
  {
    id: 'script-to-video',
    title: 'Script-to-Video & AI Storyboard',
    badge: 'Scene-by-Scene Control',
    href: '/dashboard/script-to-video',
    icon: Layers,
    desc: 'Paste, upload, or AI-generate a script. Inspect and edit every scene in an interactive storyboard before launching expensive video generation.',
  },
  {
    id: 'talking-photo',
    title: 'Talking Photo Generator',
    badge: 'Consent-Verified',
    href: '/dashboard/talking-photo',
    icon: UserCheck,
    desc: 'Upload an authorised photograph, enter a script or upload recorded audio, and generate realistic lip-synchronised talking videos via D-ID & HeyGen.',
  },
  {
    id: 'avatar-studio',
    title: 'AI Avatar Studio',
    badge: 'HeyGen Presenters',
    href: '/dashboard/avatars',
    icon: Clapperboard,
    desc: 'Choose professional virtual presenters across multiple languages, customize backgrounds and framing, and produce training or marketing videos.',
  },
  {
    id: 'voice-studio',
    title: 'AI Voice Studio',
    badge: 'ElevenLabs',
    href: '/dashboard/voices',
    icon: Mic,
    desc: 'Produce expressive studio voiceovers across accents, languages, and speaking speeds, and save directly to your Media Library.',
  },
  {
    id: 'image-studio',
    title: 'AI Image Studio',
    badge: 'FLUX.1 Pro · GPT Image 1',
    href: '/dashboard/images',
    icon: ImageIcon,
    desc: 'Create marketing visuals, product photography, characters, and background replacements ready to animate into video scenes.',
  },
  {
    id: 'product-ad',
    title: 'Product Advertisement Studio',
    badge: 'E-Commerce',
    href: '/dashboard/product-ads',
    icon: ShoppingBag,
    desc: 'Upload a product photo, describe your offer and audience, and let the platform orchestrate a complete product advertisement while preserving product identity.',
  },
  {
    id: 'video-editor',
    title: 'AI Video Editor',
    badge: 'Remotion + FFmpeg',
    href: '/dashboard/editor',
    icon: Wand2,
    desc: 'Edit scene timelines, rearrange or replace scenes, add captions, music, and brand logos, and export final 1080p/4K MP4 videos.',
  },
];

export default function ToolsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar />
      <main className="flex-1 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-3xl">
          <Badge variant="indigo">Explore AI Tools</Badge>
          <h1 className="mt-4 text-4xl font-bold text-slate-900">Every AI Creative Studio Under One Roof</h1>
          <p className="mt-3 text-slate-600">
            Every tool connects directly to modular backend adapters, free creative engines, and asynchronous render workers.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((tool) => (
            <Card key={tool.id} className="flex flex-col justify-between hover:border-indigo-200 transition-colors">
              <div id={tool.id}>
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <tool.icon className="h-5 w-5" />
                  </div>
                  <Badge>{tool.badge}</Badge>
                </div>
                <h2 className="mt-5 text-xl font-semibold text-slate-900">{tool.title}</h2>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{tool.desc}</p>
              </div>
              <Link href={tool.href} className="mt-6 block">
                <Button variant="secondary" className="w-full">
                  Open Studio <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
