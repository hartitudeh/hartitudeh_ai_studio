import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hartitudeh AI Studio — Unified AI Video Creation Platform',
  description:
    'Transform prompts, scripts, photographs, and product images into studio-grade marketing videos with AI Video Director, Veo, Kling, Runway, ElevenLabs, and HeyGen.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8fafc] text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
