import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { query } from '@hartitudeh/db';
import { GenerateScriptSchema, assertSafeCreativeInput } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = GenerateScriptSchema.parse(await req.json());
    assertSafeCreativeInput(body.topic);

    const intelligence = providerRegistry.getIntelligenceAdapter();
    const result = await intelligence.generateScript({
      topic: body.topic,
      tone: body.tone,
      durationSeconds: body.targetDurationSeconds,
      language: body.language,
    });

    if (body.projectId) {
      await query(
        `INSERT INTO scripts (project_id, user_id, title, raw_text, topic, tone, language, word_count, estimated_duration_seconds)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          body.projectId,
          user.id,
          result.title,
          result.script,
          body.topic,
          body.tone,
          body.language,
          result.script.split(/\s+/).filter(Boolean).length,
          result.estimatedDurationSeconds,
        ]
      );
    }

    return jsonOk(result);
  } catch (err) {
    return jsonError(err);
  }
}
