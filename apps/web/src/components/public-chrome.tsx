'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Film, Menu, X } from 'lucide-react';
import { Button } from './ui/primitives';

export function PublicNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md shadow-indigo-600/20">
            <Film className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900">HARTITUDEH</span>
            <span className="ml-1.5 rounded-md bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
              AI Studio
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link href="/tools" className="hover:text-slate-900 transition-colors">
            Explore AI Tools
          </Link>
          <Link href="/pricing" className="hover:text-slate-900 transition-colors">
            Free Forever
          </Link>
          <Link href="/docs" className="hover:text-slate-900 transition-colors">
            Help Centre
          </Link>
          <Link href="/dashboard" className="hover:text-slate-900 transition-colors">
            Dashboard
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link href="/login">
            <Button variant="ghost" size="sm">
              Sign in
            </Button>
          </Link>
          <Link href="/register">
            <Button size="sm">
              Start Creating
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        <button
          onClick={() => setOpen(!open)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Toggle Menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link href="/tools" onClick={() => setOpen(false)}>Explore AI Tools</Link>
            <Link href="/pricing" onClick={() => setOpen(false)}>Free Forever</Link>
            <Link href="/docs" onClick={() => setOpen(false)}>Help Centre</Link>
            <Link href="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link>
            <div className="flex gap-2 pt-2">
              <Link href="/login" className="flex-1"><Button variant="outline" className="w-full">Sign in</Button></Link>
              <Link href="/register" className="flex-1"><Button className="w-full">Register</Button></Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Film className="h-5 w-5 text-indigo-600" />
              <span>HARTITUDEH TECH</span>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              One unified AI creative environment for marketing videos, talking photos, avatars, and voiceovers.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Studios</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/tools#director" className="hover:text-indigo-600">AI Video Director</Link></li>
              <li><Link href="/tools#text-to-video" className="hover:text-indigo-600">Text &amp; Image-to-Video</Link></li>
              <li><Link href="/tools#script-to-video" className="hover:text-indigo-600">Script-to-Video</Link></li>
              <li><Link href="/tools#talking-photo" className="hover:text-indigo-600">Talking Photo &amp; Avatars</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/pricing" className="hover:text-indigo-600">Free Forever Access</Link></li>
              <li><Link href="/docs" className="hover:text-indigo-600">Documentation</Link></li>
              <li><Link href="/dashboard" className="hover:text-indigo-600">Creator Dashboard</Link></li>
              <li><Link href="/admin" className="hover:text-indigo-600">Admin Console</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Compliance</h4>
            <p className="mt-3 text-sm text-slate-600">
              Built for Nigerian &amp; global creators with multi-currency tools, cloud media storage, and likeness consent safeguards.
            </p>
          </div>
        </div>
        <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500 flex flex-col sm:flex-row justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} HARTITUDEH TECH. All rights reserved.</span>
          <span>Powered by Multi-Provider AI Orchestration</span>
        </div>
      </div>
    </footer>
  );
}
