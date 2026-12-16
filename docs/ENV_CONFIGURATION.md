# Environment Variables Guide

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Supabase or local Postgres) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase server service role key |
| `REDIS_URL` | Yes | Redis URL for BullMQ generation & render queues |
| `GEMINI_API_KEY` | Optional* | Google Gemini API key for AI Director & Scripting |
| `OPENAI_API_KEY` | Optional* | OpenAI API key for AI Director, Scripting & `gpt-image-1` |
| `FAL_API_KEY` | Optional* | fal.ai key for Veo 3, Kling 2.1 T2V/I2V, and FLUX.1 Pro |
| `RUNWAY_API_KEY` | Optional | Runway API key for Gen-4 Turbo |
| `ELEVENLABS_API_KEY` | Optional | ElevenLabs API key for AI Voice Studio |
| `HEYGEN_API_KEY` | Optional | HeyGen API key for AI Avatar Studio |
| `DID_API_KEY` | Optional | D-ID API key for Talking Photo Generator |
| `R2_ENDPOINT` / `R2_ACCOUNT_ID` | Yes (prod) | Cloudflare R2 S3 endpoint |
| `R2_ACCESS_KEY_ID` & `R2_SECRET_ACCESS_KEY` | Yes (prod) | Cloudflare R2 credentials |
| `R2_BUCKET_NAME` | Yes (prod) | Cloudflare R2 bucket name |
| `PAYSTACK_SECRET_KEY` | Yes (billing) | Paystack secret key for checkout & webhook verification |
| `FFMPEG_PATH` | Optional | Path to `ffmpeg` binary (defaults to `ffmpeg` on PATH) |

*At least one Intelligence key (`GEMINI_API_KEY` or `OPENAI_API_KEY`) and one Video key (`FAL_API_KEY` or `RUNWAY_API_KEY`) should be set for end-to-end video generation.
