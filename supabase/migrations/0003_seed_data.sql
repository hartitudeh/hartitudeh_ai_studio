-- ============================================================================
-- HARTITUDEH TECH - AI VIDEO CREATION PLATFORM
-- Migration 0003: Seed AI Providers, Models, Voices & Templates
-- ============================================================================

INSERT INTO ai_providers (slug, name, category, is_enabled, priority, fallback_provider_slug, api_base_url, rate_limit_rpm)
VALUES
  ('gemini', 'Google Gemini', 'intelligence', TRUE, 10, 'openai', 'https://generativelanguage.googleapis.com/v1beta', 120),
  ('openai', 'OpenAI', 'intelligence', TRUE, 20, 'gemini', 'https://api.openai.com/v1', 120),
  ('fal', 'fal.ai Unified Gateway', 'video', TRUE, 10, 'runway', 'https://queue.fal.run', 60),
  ('runway', 'Runway ML', 'video', TRUE, 20, 'fal', 'https://api.dev.runwayml.com/v1', 30),
  ('google_veo', 'Google Veo', 'video', TRUE, 15, 'fal', 'https://generativelanguage.googleapis.com/v1beta', 30),
  ('kling', 'Kling AI', 'video', TRUE, 25, 'fal', 'https://api.klingai.com/v1', 30),
  ('elevenlabs', 'ElevenLabs', 'voice', TRUE, 10, NULL, 'https://api.elevenlabs.io/v1', 60),
  ('heygen', 'HeyGen', 'avatar', TRUE, 10, 'd_id', 'https://api.heygen.com/v2', 30),
  ('d_id', 'D-ID', 'avatar', TRUE, 20, 'heygen', 'https://api.d-id.com', 30)
ON CONFLICT (slug) DO NOTHING;

-- Seed AI Models
INSERT INTO ai_models (provider_id, slug, display_name, capability, provider_model_id, is_enabled, supports_negative_prompt, max_duration_seconds, supported_aspect_ratios, supported_resolutions, cost_per_unit_usd, credits_per_unit, unit_type)
SELECT p.id, m.slug, m.display_name, m.capability, m.provider_model_id, TRUE, m.supports_neg, m.max_dur, m.ratios, m.res, m.cost_usd, m.credits, m.unit_type
FROM (VALUES
  ('gemini', 'gemini-2.5-flash', 'Gemini 2.5 Flash (Director & Script)', 'text_generation', 'gemini-2.5-flash', FALSE, NULL, ARRAY['16:9','9:16','1:1'], ARRAY['1080p'], 0.002, 2, 'generation'),
  ('openai', 'gpt-4o-mini', 'OpenAI GPT-4o Mini (Director & Script)', 'text_generation', 'gpt-4o-mini', FALSE, NULL, ARRAY['16:9','9:16','1:1'], ARRAY['1080p'], 0.003, 2, 'generation'),
  ('fal', 'fal-veo-3', 'Google Veo 3 (via fal.ai)', 'text_to_video', 'fal-ai/veo3', TRUE, 8, ARRAY['16:9','9:16'], ARRAY['720p','1080p'], 0.40, 25, 'generation'),
  ('fal', 'fal-kling-v2-t2v', 'Kling 2.1 Master (Text-to-Video)', 'text_to_video', 'fal-ai/kling-video/v2.1/master/text-to-video', TRUE, 10, ARRAY['16:9','9:16','1:1'], ARRAY['720p','1080p'], 0.28, 18, 'generation'),
  ('fal', 'fal-kling-v2-i2v', 'Kling 2.1 Master (Image-to-Video)', 'image_to_video', 'fal-ai/kling-video/v2.1/master/image-to-video', TRUE, 10, ARRAY['16:9','9:16','1:1'], ARRAY['720p','1080p'], 0.28, 18, 'generation'),
  ('runway', 'runway-gen4-turbo', 'Runway Gen-4 Turbo', 'image_to_video', 'gen4_turbo', FALSE, 10, ARRAY['16:9','9:16','1:1'], ARRAY['720p','1080p'], 0.25, 16, 'generation'),
  ('fal', 'fal-flux-pro', 'FLUX.1 Pro (Marketing Imagery)', 'text_to_image', 'fal-ai/flux-pro/v1.1', FALSE, NULL, ARRAY['16:9','9:16','1:1','4:5'], ARRAY['1080p'], 0.04, 4, 'image'),
  ('openai', 'gpt-image-1', 'OpenAI GPT Image 1', 'text_to_image', 'gpt-image-1', FALSE, NULL, ARRAY['16:9','9:16','1:1'], ARRAY['1080p'], 0.04, 4, 'image'),
  ('elevenlabs', 'eleven-multilingual-v2', 'ElevenLabs Multilingual v2', 'text_to_speech', 'eleven_multilingual_v2', FALSE, NULL, ARRAY['16:9'], ARRAY['1080p'], 0.03, 3, '1k_chars'),
  ('heygen', 'heygen-avatar-v2', 'HeyGen Studio Avatar v2', 'avatar_video', 'v2/video/generate', FALSE, 120, ARRAY['16:9','9:16','1:1'], ARRAY['720p','1080p'], 0.50, 30, 'generation'),
  ('d_id', 'd-id-talks', 'D-ID Talking Photo', 'talking_photo', 'talks', FALSE, 60, ARRAY['1:1','16:9','9:16'], ARRAY['720p','1080p'], 0.20, 15, 'generation')
) AS m(provider_slug, slug, display_name, capability, provider_model_id, supports_neg, max_dur, ratios, res, cost_usd, credits, unit_type)
JOIN ai_providers p ON p.slug = m.provider_slug
ON CONFLICT (slug) DO NOTHING;

-- Seed Voice Profiles (standard licensed ElevenLabs catalog presets)
INSERT INTO voice_profiles (provider_slug, provider_voice_id, name, gender, accent, language, style, is_cloned, consent_attested)
VALUES
  ('elevenlabs', '21m00Tcm4TlvDq8ikWAM', 'Rachel (Executive Studio)', 'female', 'American', 'en', 'commercial', FALSE, TRUE),
  ('elevenlabs', 'pNInz6obpgDQGcFmaJgB', 'Adam (Bold Documentary)', 'male', 'American', 'en', 'narration', FALSE, TRUE),
  ('elevenlabs', 'EXAVITQu4vr4xnSDxMaL', 'Bella (Warm Lifestyle)', 'female', 'British', 'en', 'conversational', FALSE, TRUE),
  ('elevenlabs', 'ErXwobaYiN019PkySvjV', 'Antoni (Energetic Promo)', 'male', 'International', 'en', 'energetic', FALSE, TRUE),
  ('elevenlabs', 'TxGEqnHWrfWFTfGW9XjX', 'Josh (Deep Broadcast)', 'male', 'American', 'en', 'broadcast', FALSE, TRUE),
  ('elevenlabs', 'MF3mGyEYCl7XYWbV9V6O', 'Elli (Youthful Creator)', 'female', 'International', 'en', 'social', FALSE, TRUE)
ON CONFLICT DO NOTHING;

-- Seed Video Templates
INSERT INTO templates (slug, title, description, category, style, aspect_ratio, duration_seconds, prompt_template, scene_blueprint, is_premium)
VALUES
  (
    'luxury-fashion-launch',
    'Luxury Fashion Brand Launch',
    'High-contrast editorial runway showcase with cinematic transitions and bold typography.',
    'Fashion & Luxury',
    'cinematic',
    '16:9',
    30,
    'Create a 30-second luxury fashion promotional video highlighting elegance, craftsmanship, and runway confidence.',
    '[{"scene_number":1,"duration":6,"description":"Opening silhouette reveal in golden studio light"},{"scene_number":2,"duration":8,"description":"Close-up fabric texture and bespoke tailoring motion"},{"scene_number":3,"duration":8,"description":"Confident model runway walk with dramatic dolly camera"},{"scene_number":4,"duration":8,"description":"Brand logo lockup and limited-collection call to action"}]'::jsonb,
    FALSE
  ),
  (
    'ecommerce-product-spotlight',
    'E-Commerce Product Spotlight',
    'Conversion-focused 9:16 social ad designed for Instagram Reels, TikTok, and YouTube Shorts.',
    'E-Commerce',
    'product_showcase',
    '9:16',
    20,
    'Create a fast-paced vertical product spotlight emphasizing key benefits, macro details, and an urgent offer.',
    '[{"scene_number":1,"duration":5,"description":"Hook visual showcasing the problem and hero product reveal"},{"scene_number":2,"duration":5,"description":"360-degree studio hero lighting pass"},{"scene_number":3,"duration":5,"description":"Lifestyle usage scene with upbeat energy"},{"scene_number":4,"duration":5,"description":"Offer badge and shop-now call to action"}]'::jsonb,
    FALSE
  ),
  (
    'church-ministry-announcement',
    'Ministry & Event Invitation',
    'Warm, inspiring event invitation template tailored for churches, conferences, and community outreach.',
    'Churches & Ministries',
    'documentary',
    '16:9',
    45,
    'Create an inspiring invitation video welcoming viewers to an upcoming conference with warm visuals and uplifting narration.',
    '[{"scene_number":1,"duration":10,"description":"Warm sunrise aerial view and welcoming opening statement"},{"scene_number":2,"duration":12,"description":"Community fellowship and worship atmosphere"},{"scene_number":3,"duration":13,"description":"Keynote theme highlights and speaker showcase"},{"scene_number":4,"duration":10,"description":"Date, venue, and registration details"}]'::jsonb,
    FALSE
  ),
  (
    'saas-explainer-motion',
    'SaaS Product Explainer',
    'Clean modern tech explainer converting a script into crisp motion graphics and narration.',
    'Technology & SaaS',
    'motion_graphics',
    '16:9',
    60,
    'Explain a modern SaaS workflow clearly with sleek UI visuals, problem-solution pacing, and clear CTA.',
    '[{"scene_number":1,"duration":12,"description":"Relatable workflow bottleneck hook"},{"scene_number":2,"duration":18,"description":"Platform walkthrough and automation benefits"},{"scene_number":3,"duration":15,"description":"Measurable results and customer proof"},{"scene_number":4,"duration":15,"description":"Free trial CTA and brand outro"}]'::jsonb,
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;
