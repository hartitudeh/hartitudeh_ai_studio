import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { createProjectRecord, getSupabaseAdmin, query, upsertProjectScenes } from '@hartitudeh/db';
import { ProductAdSchema, assertSafeCreativeInput } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = ProductAdSchema.parse(await req.json());
    assertSafeCreativeInput(`${body.productName} ${body.productDescription}`);

    const prompt = `Create a ${body.durationSeconds}-second product advertisement video for "${body.productName}".
Product Details: ${body.productDescription}
Target Audience: ${body.targetAudience}
Advertising Style: ${body.advertisingStyle}
CRITICAL: Preserve exact product identity, packaging, colors, and silhouette from the reference product photograph.`;

    const intelligence = providerRegistry.getIntelligenceAdapter();
    const plan = await intelligence.planProduction({
      prompt,
      durationSeconds: body.durationSeconds,
      aspectRatio: body.aspectRatio,
      style: body.advertisingStyle,
    });

    const project = body.projectId
      ? process.env.DATABASE_URL
        ? (await query('SELECT * FROM projects WHERE id = $1 AND user_id = $2', [body.projectId, user.id])).rows[0]
        : (await getSupabaseAdmin()!.from('projects').select('*').eq('id', body.projectId).eq('user_id', user.id).single()).data
      : await createProjectRecord({
          userId: user.id,
          title: `Product Ad: ${body.productName}`,
          description: body.productDescription,
          projectType: 'product_ad',
          aspectRatio: body.aspectRatio,
          targetDurationSeconds: body.durationSeconds,
          style: body.advertisingStyle,
          targetAudience: body.targetAudience,
          advertisingConcept: plan.advertisingConcept,
          directorContext: { ...plan, productImageUrl: body.productImageUrl },
        });

    await upsertProjectScenes(project.id, plan.scenes);

    let providerVoiceId = 'en-NG-EzinneNeural';
    if (body.voiceProfileId && process.env.DATABASE_URL) {
      const vp = await query<{ provider_voice_id: string }>(
        'SELECT provider_voice_id FROM voice_profiles WHERE id = $1',
        [body.voiceProfileId]
      );
      if (vp.rows[0]) providerVoiceId = vp.rows[0].provider_voice_id;
    }

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: project.id,
      jobType: 'product_ad',
      providerSlug: 'free_neural',
      modelSlug: 'hartitudeh-free-studio',
      durationSeconds: body.durationSeconds,
      resolution: '1080p',
      sceneCount: plan.scenes.length,
      inputPayload: {
        productImageUrl: body.productImageUrl,
        providerVoiceId,
        includeCaptions: true,
      },
    });

    return jsonOk({ project, plan, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
