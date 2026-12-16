import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { VoiceGenerateSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = VoiceGenerateSchema.parse(await req.json());

    let providerVoiceId = body.providerVoiceId || 'en-NG-EzinneNeural';
    let useElevenLabs = false;

    if (body.voiceProfileId && /^[0-9a-f-]{36}$/i.test(body.voiceProfileId)) {
      if (process.env.DATABASE_URL) {
        const vp = await query<{ provider_voice_id: string; provider_slug: string }>(
          'SELECT provider_voice_id, provider_slug FROM voice_profiles WHERE id = $1',
          [body.voiceProfileId]
        );
        if (vp.rows[0]) {
          providerVoiceId = vp.rows[0].provider_voice_id;
          useElevenLabs = vp.rows[0].provider_slug === 'elevenlabs' && Boolean(process.env.ELEVENLABS_API_KEY);
        }
      }
    } else if (body.voiceProfileId) {
      providerVoiceId = body.voiceProfileId;
    }

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: body.projectId ?? null,
      jobType: 'voice_generation',
      providerSlug: useElevenLabs ? 'elevenlabs' : 'free_neural',
      modelSlug: useElevenLabs ? 'eleven-multilingual-v2' : 'free-neural-tts',
      characterCount: body.text.length,
      moderationText: body.text,
      inputPayload: {
        providerSlug: useElevenLabs ? 'elevenlabs' : 'free_neural',
        providerVoiceId,
        text: body.text,
        language: body.language,
        style: body.style,
        speakingSpeed: body.speakingSpeed,
      },
    });

    return jsonOk({ job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
