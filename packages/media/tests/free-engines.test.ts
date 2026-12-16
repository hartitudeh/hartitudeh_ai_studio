import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractStockSearchKeywords,
  renderFreeMarketingVideo,
  resolveFreeVoiceId,
  synthesizeAmbientCommercialBedWav,
} from '../src/index.ts';

test('resolveFreeVoiceId maps preset IDs to Nigerian and International neural voices', () => {
  assert.equal(resolveFreeVoiceId('en-NG-EzinneNeural'), 'en-NG-EzinneNeural');
  assert.equal(resolveFreeVoiceId('21m00Tcm4TlvDq8ikWAM'), 'en-US-JennyNeural');
});

test('extractStockSearchKeywords strips meta-instructions into crisp B-roll terms', () => {
  const kw = extractStockSearchKeywords(
    'Create 3 good videos for Hartitudeh Tech, not software videos, proper 16:9 B-rolls collecting multi-currency payments'
  );
  assert.ok(!kw.includes('create'));
  assert.ok(!kw.includes('videos'));
  assert.ok(kw.split(' ').length >= 2 && kw.split(' ').length <= 4);
});

test('synthesizeAmbientCommercialBedWav produces a valid RIFF/WAVE audio buffer', () => {
  const wav = synthesizeAmbientCommercialBedWav(6);
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.ok(wav.byteLength > 100_000);
});

test('renderFreeMarketingVideo renders editorial step and impact cards cleanly at $0 cost', async () => {
  const prev = process.env.DISABLE_REMOTE_FREE_IMAGES;
  process.env.DISABLE_REMOTE_FREE_IMAGES = 'true';
  try {
    const result = await renderFreeMarketingVideo({
      prompt: 'modern fintech payment smartphone finance office',
      headline: 'Multi Currency Payments',
      stepLabel: '02',
      style: 'commercial_advertising',
      aspectRatio: '16:9',
      resolution: '720p',
      durationSeconds: 4,
      cameraMovement: 'pan_left',
      suppressFooter: true,
    });
    assert.equal(result.durationSeconds, 4);
    assert.ok(result.videoBuffer.byteLength > 10_000, 'Expected non-trivial MP4 output buffer');
    assert.ok(result.videoBuffer.subarray(4, 8).toString('ascii') === 'ftyp', 'Expected valid MP4 ftyp header');
  } finally {
    if (prev === undefined) delete process.env.DISABLE_REMOTE_FREE_IMAGES;
    else process.env.DISABLE_REMOTE_FREE_IMAGES = prev;
  }
});
