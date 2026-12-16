# Technical Handover Documentation

## Deployment Topology
- **Web & API (`apps/web`)**: Deploy to Vercel (or Node container) with all secrets configured in environment settings.
- **Background Worker (`apps/worker`)**: Deploy to a persistent Node worker host (Railway, Fly.io, Render, or Docker) with `ffmpeg` installed on PATH and Redis connectivity (`REDIS_URL`).
- **Database (`supabase/migrations`)**: Apply `0001_initial_schema.sql`, `0002_rls_policies.sql`, and `0003_seed_data.sql` in order to Supabase PostgreSQL.

## Adding New AI Providers
1. Add a new adapter implementing `VideoAdapter`, `ImageAdapter`, or `IntelligenceAdapter` in `packages/ai-adapters/src/providers/`.
2. Register the model slug in `packages/ai-adapters/src/registry.ts` and `packages/shared/src/pricing.ts`.
3. Insert the provider & model rows into `ai_providers` and `ai_models` tables (manageable dynamically via `/admin`).

## Security & Ownership
- All API keys remain strictly server-side (`apps/web` API routes and `apps/worker`).
- Media assets are stored in Cloudflare R2 under per-user prefixes (`users/<userId>/...`) and served via signed URLs.
- All Paystack webhooks verify `x-paystack-signature` using constant-time HMAC-SHA512 comparison.
