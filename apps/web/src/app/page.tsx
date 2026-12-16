'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clapperboard,
  CreditCard,
  Image as ImageIcon,
  Layers,
  Mic,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Video,
  Wand2,
} from 'lucide-react';
import { PublicFooter, PublicNavbar } from '@/components/public-chrome';
import { Badge, Button, Card } from '@/components/ui/primitives';

const DEMO_TABS = [
  {
    id: 'prompt',
    label: 'Prompt-to-Video',
    badge: 'AI Video Director + Veo / Kling',
    inputTitle: 'Natural Language Creative Brief',
    inputBody:
      '"Create a 60-second promotional video for a luxury fashion brand. Show models in tailored eveningwear, cinematic dolly transitions, energetic music, and a polished female voiceover."',
    pipeline: [
      'AI Director writes 4-scene commercial script & visual prompts',
      'Routes scene clips to Kling 2.1 / Veo 3 & voiceover to ElevenLabs',
      'FFmpeg + Remotion assembles 1080p MP4 with synced captions',
    ],
  },
  {
    id: 'script',
    label: 'Script-to-Video',
    badge: 'Interactive Storyboard Approval',
    inputTitle: 'Editable Storyboard Pipeline',
    inputBody:
      '"Scene 1: Open on Lagos skyline at golden hour. VO: Modern African commerce moves fast. Scene 2: Macro product reveal..."',
    pipeline: [
      'Analyses pasted or AI-generated script into timed scenes',
      'Review, edit, or regenerate individual scenes before rendering',
      'Exports watermark-free MP4 in 16:9, 9:16, or 1:1',
    ],
  },
  {
    id: 'talking-photo',
    label: 'Talking Photo',
    badge: 'D-ID + HeyGen Consent-Verified',
    inputTitle: 'Animate Any Authorised Portrait',
    inputBody:
      'Upload a portrait, attest likeness authorization, choose an ElevenLabs voice or upload recorded audio, and generate realistic lip-sync video.',
    pipeline: [
      'Mandatory likeness & voice consent verification check',
      'Synchronises natural head motion and lip movement',
      'Saves securely to your Cloudflare R2 Media Library',
    ],
  },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState(DEMO_TABS[0].id);
  const currentDemo = DEMO_TABS.find((t) => t.id === activeTab) ?? DEMO_TABS[0];

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-indigo-50/70 via-white to-[#f8fafc] pt-20 pb-24">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.12),transparent_60%)]" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="indigo" className="mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              100% FREE AI MARKETING VIDEO PLATFORM — NO PAYMENT REQUIRED
            </Badge>
            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl leading-[1.08]">
              One AI Studio for Scripts,{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-500 bg-clip-text text-transparent">
                Cinematic Videos, Avatars &amp; Ads
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
              Stop switching between six different AI websites. Direct, script, voice, animate, edit, and export studio-quality marketing videos in one unified workspace.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link href="/register">
                <Button size="lg">
                  Create Free Account
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/tools">
                <Button variant="outline" size="lg">
                  <Play className="h-4 w-4" />
                  Explore All AI Tools
                </Button>
              </Link>
            </div>

            {/* Interactive Workflow Demonstration (Prompt-to-Video / Script-to-Video / Talking Photo) */}
            <div className="mx-auto mt-16 max-w-5xl text-left">
              <div className="flex flex-wrap justify-center gap-2 mb-4">
                {DEMO_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-xl px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                        : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 shadow-2xs'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <Card className="border-indigo-200/80 bg-white p-6 sm:p-8 shadow-xl shadow-indigo-950/5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-5 border-b border-slate-200">
                  <div>
                    <Badge variant="warning">{currentDemo.badge}</Badge>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900">{currentDemo.inputTitle}</h3>
                  </div>
                  <Link href="/dashboard/director">
                    <Button size="sm" variant="secondary">
                      Launch in Studio <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
                <div className="mt-6 grid gap-6 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-2">
                      Creator Input
                    </div>
                    <p className="text-sm leading-relaxed text-slate-700">{currentDemo.inputBody}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 mb-3">
                      Orchestrated Execution Pipeline
                    </div>
                    <ul className="space-y-2.5">
                      {currentDemo.pipeline.map((step) => (
                        <li key={step} className="flex items-start gap-2.5 text-sm text-slate-700">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Feature Overview */}
        <section className="py-20 border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-3xl font-bold text-slate-900">10 Integrated Creative Studios</h2>
              <p className="mt-3 text-slate-600">
                Every stage of video production connected through modular AI provider adapters and asynchronous render workers.
              </p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: Bot, title: 'AI Video Director', desc: 'Describe an idea in plain language; the AI plans concepts, scripts, scenes, voiceovers, and renders the complete video.' },
                { icon: Video, title: 'Text & Image-to-Video', desc: 'Auto-expands briefs into multi-scene commercials with Pixabay HD B-roll, neural voiceover, pop captions, and PiP host clips.' },
                { icon: Layers, title: 'Script-to-Video Storyboard', desc: 'Paste or generate scripts, review and approve each scene in an editable storyboard before launching render jobs.' },
                { icon: UserCheck, title: 'Talking Photo & AI Avatars', desc: 'Animate authorised portraits or select virtual presenters with multilingual lip synchronization.' },
                { icon: Mic, title: 'AI Voice Studio', desc: 'Generate realistic studio narration in Nigerian, US, and British accents, tones, and speaking speeds.' },
                { icon: ShoppingBag, title: 'Product Ad & Image Studio', desc: 'Transform product photographs into high-converting vertical and widescreen video advertisements.' },
              ].map((feat) => (
                <Card key={feat.title} className="hover:border-indigo-300 transition-colors">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 mb-4">
                    <feat.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{feat.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="py-20 border-b border-slate-200 bg-[#f8fafc]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-3xl font-bold text-slate-900">How It Works</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-4">
              {[
                { step: '01', title: 'Describe or Upload', desc: 'Enter a prompt, upload a script, or add a presenter video or product photo.' },
                { step: '02', title: 'Approve Storyboard', desc: 'Edit scenes, swap voices, or refine individual scenes with AI.' },
                { step: '03', title: 'Background Generation', desc: 'Workers fetch HD B-roll, synthesize voiceovers, and assemble via FFmpeg.' },
                { step: '04', title: 'Edit & Download MP4', desc: 'Fine-tune in the Scene Video Editor and download in 1080p/4K.' },
              ].map((item) => (
                <Card key={item.step}>
                  <span className="text-xs font-bold text-indigo-600">STEP {item.step}</span>
                  <h3 className="mt-2 text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Free Forever Section */}
        <section className="py-20 border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="success">100% Free Forever · ₦0 / $0</Badge>
            <h2 className="mt-4 text-3xl font-bold text-slate-900">Create Marketing Videos Without Paying a Kobo</h2>
            <p className="mt-3 text-slate-600">
              Every creator, small business, church, and marketer gets unlimited access to AI Video Director, Text-to-Video, Script-to-Video, Image-to-Video, Voice Studio, and AI Image Studio completely free.
            </p>
            <Card className="mt-8 border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-white text-left">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Open Creator Access — Free Forever</h3>
                  <p className="text-sm text-emerald-700 font-medium mt-1">₦0 / month · Unlimited marketing videos &amp; voiceovers</p>
                </div>
                <Link href="/register">
                  <Button size="lg">Start Creating Free <ArrowRight className="h-4 w-4" /></Button>
                </Link>
              </div>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2 text-sm text-slate-700">
                {[
                  'Unlimited Text-to-Video & Image-to-Video (up to 5 min)',
                  'AI Video Director & Interactive Script Storyboards',
                  'Free Nigerian & International Neural Voiceovers',
                  'AI Image Studio, Product Ad Studio & MP4 Downloads',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>

        {/* Testimonials & FAQ */}
        <section className="py-20 bg-[#f8fafc]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid gap-12 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Built for Creators, Agencies &amp; Brands</h2>
              <div className="mt-6 space-y-4">
                {[
                  {
                    quote: 'We cut our product ad turnaround from 5 days to 20 minutes with synced voiceover and stock B-roll.',
                    author: 'Adaeze O. — E-Commerce Growth Lead, Lagos',
                  },
                  {
                    quote: 'Being able to edit scene 3 in the storyboard without regenerating the whole campaign saves us huge production time.',
                    author: 'Tunde B. — Creative Agency Director',
                  },
                ].map((t) => (
                  <Card key={t.author}>
                    <p className="text-sm text-slate-700 italic">&ldquo;{t.quote}&rdquo;</p>
                    <p className="mt-3 text-xs font-semibold text-indigo-600">{t.author}</p>
                  </Card>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-bold text-slate-900">Frequently Asked Questions</h2>
              <div className="mt-6 space-y-4">
                {[
                  {
                    q: 'What happens if an AI provider fails during generation?',
                    a: 'Our engine automatically retries transient errors and falls back cleanly without breaking your project.',
                  },
                  {
                    q: 'Can I edit individual scenes without starting over?',
                    a: 'Yes. Both the Script-to-Video Storyboard and AI Video Director support single-scene editing and regeneration.',
                  },
                  {
                    q: 'How do you protect against unauthorised Talking Photo misuse?',
                    a: 'Every Talking Photo and Voice Cloning workflow requires explicit consent verification and logs attestations in our audit trail.',
                  },
                ].map((faq) => (
                  <Card key={faq.q}>
                    <h3 className="text-sm font-semibold text-slate-900">{faq.q}</h3>
                    <p className="mt-1.5 text-sm text-slate-600">{faq.a}</p>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
