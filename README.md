# HARTITUDEH TECH — AI Video Creation Platform

A unified, modular, API-driven AI Video Creation SaaS platform built with Next.js, TypeScript, Tailwind CSS, PostgreSQL/Supabase, Redis + BullMQ, Remotion, FFmpeg, Cloudflare R2, and Paystack.

## Architecture Overview

```
AI Video Maker/
├── apps/
│   ├── web/                  # Next.js 15 App Router (Public site, Dashboards, Admin, /api/v1/*)
│   └── worker/               # BullMQ background workers + Remotion composition + FFmpeg assembly
├── packages/
│   ├── shared/               # Domain types, Zod validation, moderation, Pricing Engine
│   ├── db/                   # PostgreSQL pool, ACID CreditLedgerService, repositories
│   ├── ai-adapters/          # Real HTTP adapters: Gemini, OpenAI, fal.ai (Veo/Kling/FLUX), Runway, ElevenLabs, HeyGen, D-ID
│   └── media/                # Cloudflare R2 S3 storage, Paystack billing, FFmpeg assembler
├── supabase/migrations/      # Complete 20-table PostgreSQL schema, RLS policies, and seed data
└── docs/                     # API, Environment, Testing, and Handover documentation
```

## Quick Start

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   Fill in your Supabase, Redis, AI provider, Cloudflare R2, and Paystack keys (see `docs/ENV_CONFIGURATION.md`).

2. **Start local PostgreSQL & Redis (optional for local dev):**
   ```bash
   docker compose up -d
   ```
   Docker automatically initializes PostgreSQL with `supabase/migrations/0001_initial_schema.sql`, `0002_rls_policies.sql`, and `0003_seed_data.sql`.

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Run tests & typecheck:**
   ```bash
   npm test
   npm run typecheck
   ```

5. **Run web app & worker:**
   ```bash
   npm run dev
   npm run dev:worker
   ```

## Core Features Implemented
- **Public Website & Auth**: Homepage with interactive workflow demos, Tools Showcase, NGN/USD Pricing, Docs, Email/Google Auth.
- **User Dashboard (20 Navigation Modules)**: Overview, Create Video, AI Video Director, Text-to-Video, Script-to-Video Storyboard, Image-to-Video, Talking Photo (with mandatory consent verification), AI Avatar Studio, AI Image Studio, Product Ad Generator, AI Voice Studio, Scene Video Editor, Templates, My Projects, Media Library, Brand Kit, Credit Wallet, Subscription & Billing, Settings, Help & Support.
- **Credit & Monetisation Engine**: Atomic row-locked credit reservation, settlement, and automatic refund on job failure; Paystack webhook HMAC-SHA512 verification.
- **Admin Dashboard**: User management, AI provider toggles/fallbacks, financial monitoring, generation job monitoring & retry, platform analytics.
