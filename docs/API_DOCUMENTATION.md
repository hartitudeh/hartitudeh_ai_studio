# API v1 Documentation

All endpoints return `{ "success": true, "data": ... }` on success or `{ "success": false, "error": { "code", "message", "details" } }` on error.

## Authentication
- `POST /api/v1/auth/register` — Register user, trigger email verification, provision wallet (50 starter credits)
- `POST /api/v1/auth/login` — Authenticate and set `HttpOnly` session cookies
- `POST /api/v1/auth/logout` — Clear session cookies
- `POST /api/v1/auth/forgot-password` — Send Supabase password recovery email
- `GET /api/v1/auth/me` — Get current user, profile, wallet, and active subscription

## Projects
- `GET /api/v1/projects` — List user projects
- `POST /api/v1/projects` — Create new project
- `GET /api/v1/projects/:id` — Fetch project, scenes, latest script, and recent jobs
- `PATCH /api/v1/projects/:id` — Update project metadata or editor state
- `DELETE /api/v1/projects/:id` — Delete project

## AI Video Director
- `POST /api/v1/director/plan` — Generate concept, script, and storyboard scenes from natural language
- `POST /api/v1/director/refine` — Refine targeted scene or overall plan while preserving project context
- `POST /api/v1/director/generate` — Reserve credits and dispatch multi-scene production job

## Video Generation
- `POST /api/v1/videos/text-to-video` — Dispatch Text-to-Video job (Veo 3, Kling 2.1, Runway)
- `POST /api/v1/videos/image-to-video` — Dispatch Image-to-Video job
- `GET /api/v1/videos/jobs/:id` — Poll generation job progress and output URLs
- `POST /api/v1/videos/jobs/:id/cancel` — Cancel active job and refund reserved credits

## Script-to-Video & Storyboard
- `POST /api/v1/scripts/generate` — Generate script from topic
- `POST /api/v1/scripts/analyse` — Analyse script and create editable storyboard scenes
- `POST /api/v1/storyboards/generate` — Approve storyboard and enqueue video generation
- `PATCH /api/v1/scenes/:id` — Edit scene prompt, voiceover, duration, or order
- `DELETE /api/v1/scenes/:id` — Remove scene
- `POST /api/v1/scenes/:id/regenerate` — Regenerate a single scene without regenerating the entire project

## Talking Photo, Avatars, Voice, Images & Product Ads
- `POST /api/v1/talking-photo/generate` — Requires `consentAttested: true`
- `GET /api/v1/avatars` & `POST /api/v1/avatars/generate`
- `GET /api/v1/voices` & `POST /api/v1/voices/generate`
- `POST /api/v1/images/generate`
- `POST /api/v1/product-ads/generate`

## Media, Rendering, Credits & Payments
- `POST /api/v1/media/upload`, `GET /api/v1/media`, `DELETE /api/v1/media/:id`
- `POST /api/v1/render`, `GET /api/v1/render/:id`
- `GET /api/v1/credits`, `GET /api/v1/credits/history`, `GET /api/v1/subscriptions`
- `POST /api/v1/payments/initialize`, `POST /api/v1/payments/webhook` (HMAC-SHA512 verified)

## Administration (`admin` / `super_admin` only)
- `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id`
- `GET /api/v1/admin/analytics`, `GET /api/v1/admin/revenue`
- `GET /api/v1/admin/generations`, `POST /api/v1/admin/generations/:id/retry`
- `GET /api/v1/admin/providers`, `PATCH /api/v1/admin/providers/:id`
