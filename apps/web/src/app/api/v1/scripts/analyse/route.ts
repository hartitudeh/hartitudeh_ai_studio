import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { createProjectRecord, getSupabaseAdmin, query, upsertProjectScenes } from '@hartitudeh/db';
import { AnalyseScriptSchema, assertSafeCreativeInput } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = AnalyseScriptSchema.parse(await req.json());
    assertSafeCreativeInput(body.scriptText);

    const intelligence = providerRegistry.getIntelligenceAdapter();
    const analysis = await intelligence.analyseScriptToScenes({
      scriptText: body.scriptText,
      style: body.style,
      aspectRatio: body.aspectRatio,
    });

    let project;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      if (body.projectId) {
        const { data } = await sb
          .from('projects')
          .update({ status: 'storyboard_ready', style: body.style, aspect_ratio: body.aspectRatio })
          .eq('id', body.projectId)
          .eq('user_id', user.id)
          .select('*')
          .single();
        project = data;
      } else {
        project = await createProjectRecord({
          userId: user.id,
          title: analysis.summary.slice(0, 80) || 'Script-to-Video Project',
          description: analysis.summary,
          projectType: 'script_to_video',
          aspectRatio: body.aspectRatio,
          style: body.style,
          targetDurationSeconds: analysis.scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
        });
        await sb.from('projects').update({ status: 'storyboard_ready' }).eq('id', project.id);
      }
      await sb.from('scripts').insert({
        project_id: project.id,
        user_id: user.id,
        title: project.title,
        raw_text: body.scriptText,
        word_count: body.scriptText.split(/\s+/).filter(Boolean).length,
        analysis: { summary: analysis.summary },
      });
    } else {
      project = body.projectId
        ? (
            await query(
              `UPDATE projects SET status = 'storyboard_ready', style = $3, aspect_ratio = $4 WHERE id = $1 AND user_id = $2 RETURNING *`,
              [body.projectId, user.id, body.style, body.aspectRatio]
            )
          ).rows[0]
        : await createProjectRecord({
            userId: user.id,
            title: analysis.summary.slice(0, 80) || 'Script-to-Video Project',
            description: analysis.summary,
            projectType: 'script_to_video',
            aspectRatio: body.aspectRatio,
            style: body.style,
            targetDurationSeconds: analysis.scenes.reduce((acc, s) => acc + s.durationSeconds, 0),
          });

      await query("UPDATE projects SET status = 'storyboard_ready' WHERE id = $1", [project.id]);
      await query(
        `INSERT INTO scripts (project_id, user_id, title, raw_text, word_count, analysis)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [
          project.id,
          user.id,
          project.title,
          body.scriptText,
          body.scriptText.split(/\s+/).filter(Boolean).length,
          JSON.stringify({ summary: analysis.summary }),
        ]
      );
    }

    const scenes = await upsertProjectScenes(project.id, analysis.scenes);
    return jsonOk({ project, summary: analysis.summary, scenes }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
