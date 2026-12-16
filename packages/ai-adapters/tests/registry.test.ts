import test from 'node:test';
import assert from 'node:assert/strict';
import { ProviderNotConfiguredError } from '@hartitudeh/shared';
import { AIProviderRegistry, buildStructuredFallbackPlan } from '../src/index.ts';

test('AIProviderRegistry routes model slugs to correct adapters', () => {
  const registry = new AIProviderRegistry();
  assert.equal(registry.getVideoAdapter('fal-veo-3').providerModelId, 'fal-ai/veo3');
  assert.equal(registry.getVideoAdapter('runway-gen4-turbo').adapter.slug, 'runway');
  assert.equal(registry.getImageAdapter('gpt-image-1').adapter.slug, 'openai');
  assert.equal(registry.getImageAdapter('free-flux').adapter.slug, 'free-flux');
});

test('Explicit paid intelligence provider throws ProviderNotConfiguredError when its key is missing, while default falls back to FreeIntelligenceAdapter', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenai = process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  const registry = new AIProviderRegistry();
  assert.throws(() => registry.getIntelligenceAdapter('openai'), ProviderNotConfiguredError);
  assert.equal(registry.getIntelligenceAdapter(), registry.freeIntelligence);

  if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
  if (prevOpenai !== undefined) process.env.OPENAI_API_KEY = prevOpenai;
});

test('buildStructuredFallbackPlan expands campaign briefs into problem-to-solution B-roll scenes without raw meta text', () => {
  const plan = buildStructuredFallbackPlan({
    prompt:
      'Create 3 good videos for Hartitudeh Tech, not software videos, like a proper 16:9 video with B-rolls that starts with the problem and flows well until the solution is revealed. Target length is about 60-90 seconds. Our main page is outdated, and we also collect payment for users in multiple currencies.',
    durationSeconds: 60,
    aspectRatio: '16:9',
    style: 'commercial_advertising',
  });

  assert.ok(plan.scenes.length >= 6, `Expected >= 6 scenes for 60s ad, got ${plan.scenes.length}`);
  assert.equal(plan.totalDurationSeconds, 60);
  assert.ok(plan.scenes.every((s) => !s.title.toLowerCase().includes('create 3 good videos')));
  assert.ok(plan.scenes.some((s) => s.voiceoverText.toLowerCase().includes('currenc')));
  assert.ok(plan.scenes.some((s) => s.title.includes('HARTITUDEH TECH')));
});
