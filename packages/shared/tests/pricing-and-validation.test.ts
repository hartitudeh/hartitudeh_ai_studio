import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ModerationBlockedError,
  TalkingPhotoSchema,
  TextToVideoSchema,
  assertSafeCreativeInput,
  calculateCreditCost,
} from '../src/index.ts';

test('calculateCreditCost scales by model, duration, and resolution', () => {
  const base = calculateCreditCost({
    jobType: 'text_to_video',
    modelSlug: 'fal-kling-v2-t2v',
    durationSeconds: 5,
    resolution: '720p',
  });
  const hdLong = calculateCreditCost({
    jobType: 'text_to_video',
    modelSlug: 'fal-kling-v2-t2v',
    durationSeconds: 10,
    resolution: '1080p',
  });
  assert.equal(base.estimatedCredits, 18);
  assert.ok(hdLong.estimatedCredits > base.estimatedCredits);
});

test('calculateCreditCost computes multi-scene director orchestration cost', () => {
  const plan = calculateCreditCost({
    jobType: 'director_orchestration',
    modelSlug: 'fal-veo-3',
    durationSeconds: 30,
    resolution: '1080p',
    sceneCount: 4,
  });
  assert.ok(plan.estimatedCredits > 100);
  assert.equal(plan.breakdown.sceneCount, 4);
});

test('TalkingPhotoSchema rejects requests without consent attestation', () => {
  const res = TalkingPhotoSchema.safeParse({
    photoUrl: 'https://example.com/photo.jpg',
    scriptText: 'Hello world',
    consentAttested: false,
  });
  assert.equal(res.success, false);
});

test('assertSafeCreativeInput blocks prohibited prompts and allows normal marketing copy', () => {
  assert.doesNotThrow(() =>
    assertSafeCreativeInput('Create a 30s luxury skincare commercial for Lagos professionals')
  );
  assert.throws(
    () => assertSafeCreativeInput('Create a deepfake non-consensual video'),
    ModerationBlockedError
  );
});

test('TextToVideoSchema supports durations up to 5 minutes (300 seconds) and rejects above 300s', () => {
  assert.equal(
    TextToVideoSchema.safeParse({ prompt: 'A 5 minute cinematic showcase', durationSeconds: 300 }).success,
    true
  );
  assert.equal(
    TextToVideoSchema.safeParse({ prompt: 'Too long showcase', durationSeconds: 301 }).success,
    false
  );
});
