import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } from 'msedge-tts';

export const FREE_NEURAL_VOICES = [
  { id: 'en-NG-EzinneNeural', name: 'Ezinne (Nigerian Female)', gender: 'female', accent: 'Nigerian' },
  { id: 'en-NG-AbeoNeural', name: 'Abeo (Nigerian Male)', gender: 'male', accent: 'Nigerian' },
  { id: 'en-US-JennyNeural', name: 'Jenny (Studio Female)', gender: 'female', accent: 'American' },
  { id: 'en-US-GuyNeural', name: 'Guy (Executive Male)', gender: 'male', accent: 'American' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia (Warm British Female)', gender: 'female', accent: 'British' },
  { id: 'en-GB-RyanNeural', name: 'Ryan (Broadcast British Male)', gender: 'male', accent: 'British' },
] as const;

const ELEVENLABS_TO_EDGE_VOICE_MAP: Record<string, string> = {
  '21m00Tcm4TlvDq8ikWAM': 'en-US-JennyNeural',
  pNInz6obpgDQGcFmaJgB: 'en-US-GuyNeural',
  EXAVITQu4vr4xnSDxMaL: 'en-GB-SoniaNeural',
  ErXwobaYiN019PkySvjV: 'en-NG-AbeoNeural',
  TxGEqnHWrfWFTfGW9XjX: 'en-GB-RyanNeural',
  MF3mGyEYCl7XYWbV9V6O: 'en-NG-EzinneNeural',
};

export function resolveFreeVoiceId(requestedId?: string): string {
  if (!requestedId) return 'en-NG-EzinneNeural';
  if (requestedId.includes('Neural')) return requestedId;
  return ELEVENLABS_TO_EDGE_VOICE_MAP[requestedId] ?? 'en-US-JennyNeural';
}

export async function synthesizeFreeNeuralVoice(params: {
  text: string;
  voiceId?: string;
  speakingSpeed?: number;
}): Promise<{ audioBuffer: Buffer; mimeType: string; voiceUsed: string }> {
  const voiceUsed = resolveFreeVoiceId(params.voiceId);
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceUsed, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hartitudeh-tts-'));
  try {
    const prosody = new ProsodyOptions();
    const speedPct = Math.round(((params.speakingSpeed ?? 1.0) - 1.0) * 100);
    prosody.rate = `${speedPct >= 0 ? '+' : ''}${speedPct}%`;

    const { audioFilePath } = await tts.toFile(workDir, params.text, prosody);
    const audioBuffer = await fs.readFile(audioFilePath);
    return {
      audioBuffer,
      mimeType: 'audio/mpeg',
      voiceUsed,
    };
  } finally {
    tts.close();
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
