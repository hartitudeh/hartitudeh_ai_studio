import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { createProjectRecord, getSupabaseAdmin, query, upsertProjectScenes } from '@hartitudeh/db';
import { DirectorPlanSchema, assertSafeCreativeInput } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit(`director:plan:${user.id}`, 15, 60_000);
    const body = DirectorPlanSchema.parse(await req.json());
    assertSafeCreativeInput(body.prompt);

    let brandContext: string | undefined;
    if (body.brandKitId) {
      if (!process.env.DATABASE_URL) {
        const sb = getSupabaseAdmin();
        const { data: bk } = sb
          ? await sb.from('brand_kits').select('name, tagline, brand_voice').eq('id', body.brandKitId).eq('user_id', user.id).maybeSingle()
          : { data: null };
        if (bk) {
          brandContext = `Brand: ${bk.name}. Tagline: ${bk.tagline ?? ''}. Voice: ${bk.brand_voice ?? ''}`;
        }
      } else {
        const bk = await query<{ name: string; tagline: string | null; brand_voice: string | null }>(
          'SELECT name, tagline, brand_voice FROM brand_kits WHERE id = $1 AND user_id = $2',
          [body.brandKitId, user.id]
        );
        if (bk.rows[0]) {
          brandContext = `Brand: ${bk.rows[0].name}. Tagline: ${bk.rows[0].tagline ?? ''}. Voice: ${bk.rows[0].brand_voice ?? ''}`;
        }
      }
    }

    const intelligence = providerRegistry.getIntelligenceAdapter(body.providerSlug);
    const plan = await intelligence.planProduction({
      prompt: body.prompt,
      durationSeconds: body.durationSeconds,
      aspectRatio: body.aspectRatio,
      style: body.style,
      brandContext,
    });

    let project;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      if (body.projectId) {
        const { data } = await sb
          .from('projects')
          .update({
            title: plan.title,
            description: body.prompt,
            status: 'storyboard_ready',
            style: plan.style,
            target_audience: plan.targetAudience,
            advertising_concept: plan.advertisingConcept,
            director_context: plan,
          })
          .eq('id', body.projectId)
          .eq('user_id', user.id)
          .select('*')
          .single();
        project = data;
      } else {
        project = await createProjectRecord({
          userId: user.id,
          title: plan.title,
          description: body.prompt,
          projectType: 'ai_director',
          aspectRatio: plan.aspectRatio || body.aspectRatio,
          targetDurationSeconds: plan.totalDurationSeconds || body.durationSeconds,
          style: plan.style,
          targetAudience: plan.targetAudience,
          advertisingConcept: plan.advertisingConcept,
          brandKitId: body.brandKitId ?? null,
          directorContext: plan as unknown as Record<string, unknown>,
        });
        await sb.from('projects').update({ status: 'storyboard_ready' }).eq('id', project.id);
      }

      await sb.from('scripts').insert({
        project_id: project.id,
        user_id: user.id,
        title: plan.title,
        raw_text: plan.fullScript,
        topic: body.prompt,
        estimated_duration_seconds: plan.totalDurationSeconds || body.durationSeconds,
      });
    } else {
      project = body.projectId
        ? (
            await query(
              `UPDATE projects
               SET title = $3,
                   description = $4,
                   status = 'storyboard_ready',
                   style = $5,
                   target_audience = $6,
                   advertising_concept = $7,
                   director_context = $8::jsonb
               WHERE id = $1 AND user_id = $2
               RETURNING *`,
              [
                body.projectId,
                user.id,
                plan.title,
                body.prompt,
                plan.style,
                plan.targetAudience,
                plan.advertisingConcept,
                JSON.stringify(plan),
              ]
            )
          ).rows[0]
        : await createProjectRecord({
            userId: user.id,
            title: plan.title,
            description: body.prompt,
            projectType: 'ai_director',
            aspectRatio: plan.aspectRatio || body.aspectRatio,
            targetDurationSeconds: plan.totalDurationSeconds || body.durationSeconds,
            style: plan.style,
            targetAudience: plan.targetAudience,
            advertisingConcept: plan.advertisingConcept,
            brandKitId: body.brandKitId ?? null,
            directorContext: plan as unknown as Record<string, unknown>,
          });

      await query("UPDATE projects SET status = 'storyboard_ready' WHERE id = $1", [project.id]);
      await query(
        `INSERT INTO scripts (project_id, user_id, title, raw_text, topic, estimated_duration_seconds)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          project.id,
          user.id,
          plan.title,
          plan.fullScript,
          body.prompt,
          plan.totalDurationSeconds || body.durationSeconds,
        ]
      );
    }

    const scenes = await upsertProjectScenes(project.id, plan.scenes);
    return jsonOk({ project, plan, scenes }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
