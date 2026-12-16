import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PaystackService, generateSrtSubtitles } from '../src/index.ts';

test('PaystackService.verifyWebhookSignature validates HMAC-SHA512 signatures', () => {
  const prev = process.env.PAYSTACK_WEBHOOK_SECRET;
  process.env.PAYSTACK_WEBHOOK_SECRET = 'test_secret_key_123';

  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'HT_123' } });
  const validSig = crypto
    .createHmac('sha512', 'test_secret_key_123')
    .update(body)
    .digest('hex');

  assert.equal(PaystackService.verifyWebhookSignature(body, validSig), true);
  assert.equal(PaystackService.verifyWebhookSignature(body, '0'.repeat(128)), false);
  assert.equal(PaystackService.verifyWebhookSignature(body, null), false);

  if (prev === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
  else process.env.PAYSTACK_WEBHOOK_SECRET = prev;
});

test('generateSrtSubtitles produces sequential SRT blocks matching scene durations', () => {
  const srt = generateSrtSubtitles([
    { sceneNumber: 1, videoUrl: 'https://a.mp4', voiceoverText: 'Welcome to Hartitudeh.', durationSeconds: 5 },
    { sceneNumber: 2, videoUrl: 'https://b.mp4', voiceoverText: 'Create videos in minutes.', durationSeconds: 6 },
  ]);

  assert.match(srt, /00:00:00,000 --> 00:00:05,000/);
  assert.match(srt, /00:00:05,000 --> 00:00:11,000/);
  assert.match(srt, /Welcome to Hartitudeh\./);
});
