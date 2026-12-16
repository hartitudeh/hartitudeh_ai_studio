import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { getSupabaseAdmin, query, upsertProjectScenes } from '@hartitudeh/db';
import {
  AppError,
  DirectorRefineSchema,
  assertSafeCreativeInput,
  type DirectorPlanResult,
} from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = DirectorRefineSchema.parse(await req.json());
    assertSafeCreativeInput(body.instruction);

    let project: { id: string; director_context: DirectorPlanResult } | undefined;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      const { data } = await sb
        .from('projects')
        .select('id, director_context')
        .eq('id', body.projectId)
        .eq('user_id', user.id)
        .maybeSingle();
      project = data as typeof project;
    } else {
      const projRes = await query<{ id: string; director_context: DirectorPlanResult }>(
        'SELECT id, director_context FROM projects WHERE id = $1 AND user_id = $2',
        [body.projectId, user.id]
      );
      project = projRes.rows[0];
    }

    if (!project) throw new AppError('NOT_FOUND', 'Project not found.', 404);

    let targetScene = body.targetSceneNumber;
    if (!targetScene) {
      const numMatch = body.instruction.match(/scene\s+(\d+)/i);
      if (numMatch) targetScene = Number(numMatch[1]);
    }

    const intelligence = providerRegistry.getIntelligenceAdapter();
    const refinedPlan = await intelligence.refinePlan({
      currentPlan: project.director_context,
      instruction: body.instruction,
      targetSceneNumber: targetScene,
    });

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      await sb
        .from('projects')
        .update({ title: refinedPlan.title, style: refinedPlan.style, director_context: refinedPlan })
        .eq('id', project.id);

      let scenes;
      if (targetScene) {
        const modified = refinedPlan.scenes.find((s) => s.sceneNumber === targetScene);
        if (modified) {
          await sb
            .from('scenes')
            .update({
              title: modified.title,
              description: modified.description,
              visual_prompt: modified.visualPrompt,
              negative_prompt: modified.negativePrompt ?? null,
              voiceover_text: modified.voiceoverText,
              duration_seconds: modified.durationSeconds,
              transition_type: modified.transitionType,
              camera_movement: modified.cameraMovement,
              status: 'pending',
            })
            .eq('project_id', project.id)
            .eq('scene_number', targetScene);
        }
        const { data } = await sb.from('scenes').select('*').eq('project_id', project.id).order('scene_number', { ascending: true });
        scenes = data ?? [];
      } else {
        scenes = await upsertProjectScenes(project.id, refinedPlan.scenes);
      }

      return jsonOk({
        refinedSceneNumber: targetScene ?? null,
        plan: refinedPlan,
        scenes,
      });
    }

    await query(
      `UPDATE projects
       SET title = $2,
           style = $3,
           director_context = $4::jsonb
       WHERE id = $1`,
      [project.id, refinedPlan.title, refinedPlan.style, JSON.stringify(refinedPlan)]
    );

    let scenes;
    if (targetScene) {
      const modified = refinedPlan.scenes.find((s) => s.sceneNumber === targetScene);
      if (modified) {
        await query(
          `UPDATE scenes
           SET title = $3,
               description = $4,
               visual_prompt = $5,
               negative_prompt = $6,
               voiceover_text = $7,
               duration_seconds = $8,
               transition_type = $9,
               camera_movement = $10,
               status = 'pending'
           WHERE project_id = $1 AND scene_number = $2`,
          [
            project.id,
            targetScene,
            modified.title,
            modified.description,
            modified.visualPrompt,
            modified.negativePrompt ?? null,
            modified.voiceoverText,
            modified.durationSeconds,
            modified.transitionType,
            modified.cameraMovement,
          ]
        );
      }
      const allScenes = await query(
        'SELECT * FROM scenes WHERE project_id = $1 ORDER BY scene_number ASC',
        [project.id]
      );
      scenes = allScenes.rows;
    } else {
      scenes = await upsertProjectScenes(project.id, refinedPlan.scenes);
    }

    return jsonOk({
      refinedSceneNumber: targetScene ?? null,
      plan: refinedPlan,
      scenes,
    });
  } catch (err) {
    return jsonError(err);
  }
}
