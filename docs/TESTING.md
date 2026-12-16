# Testing & Acceptance Verification Guide

## Automated Unit Tests
Run the workspace test suite:
```bash
npm test
```

Covered suites:
- `@hartitudeh/shared`: Internal Pricing Engine (`calculateCreditCost`), Talking Photo consent schema enforcement, and content moderation guard.
- `@hartitudeh/media`: Paystack HMAC-SHA512 webhook signature validation and SRT subtitle timestamp generation.
- `@hartitudeh/ai-adapters`: Provider model routing and explicit `ProviderNotConfiguredError` verification (ensuring zero hardcoded/fake AI responses).

## Acceptance Test Checklist (SRS Section 15)
1. **Registration**: `POST /api/v1/auth/register` -> email verification -> `/dashboard` displays 50 starter credits.
2. **Text-to-Video**: `/dashboard/text-to-video` -> reserves credits -> worker executes fal.ai/Runway -> MP4 preview & download.
3. **Script-to-Video**: `/dashboard/script-to-video` -> analyse script -> edit storyboard -> approve -> complete video.
4. **Talking Photo**: `/dashboard/talking-photo` -> requires consent checkbox -> D-ID generates lip-sync MP4.
5. **Voice Generation**: `/dashboard/voices` -> ElevenLabs synthesizes MP3 -> saved to Media Library.
6. **Scene Regeneration**: `/dashboard/projects/:id` -> `POST /api/v1/scenes/:id/regenerate` updates only that scene.
7. **Credit Deduction & Refunds**: Verified via `CreditLedgerService` row locks and automatic failure refunds.
8. **Payment**: `POST /api/v1/payments/initialize` -> Paystack checkout -> `POST /api/v1/payments/webhook` grants credits.
