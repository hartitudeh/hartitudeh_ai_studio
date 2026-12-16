import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { FREE_NEURAL_VOICES } from '@hartitudeh/media';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const freeVoices = FREE_NEURAL_VOICES.map((v) => ({
      id: v.id,
      provider_slug: 'free_neural',
      provider_voice_id: v.id,
      name: `${v.name} (Free)`,
      gender: v.gender,
      accent: v.accent,
      language: 'en',
      style: 'neural',
    }));

    let dbVoices: unknown[] = [];
    if (process.env.ELEVENLABS_API_KEY) {
      if (process.env.DATABASE_URL) {
        const res = await query(
          `SELECT * FROM voice_profiles
           WHERE is_active = TRUE AND (owner_user_id IS NULL OR owner_user_id = $1)
           ORDER BY is_cloned ASC, name ASC`,
          [user.id]
        );
        dbVoices = res.rows;
      } else {
        const sb = getSupabaseAdmin();
        if (sb) {
          const { data } = await sb.from('voice_profiles').select('*').eq('is_active', true);
          dbVoices = data ?? [];
        }
      }
    }

    return jsonOk({
      configured: true,
      elevenlabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
      voices: [...freeVoices, ...dbVoices],
    });
  } catch (err) {
    return jsonError(err);
  }
}
