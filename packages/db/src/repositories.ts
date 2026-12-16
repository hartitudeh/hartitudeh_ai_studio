import { AppError, type GenerationStatus, type JobType, type ProjectType, type StoryboardSceneInput } from '@hartitudeh/shared';
import { getSupabaseAdmin, query, withTransaction } from './client.ts';

function requireSupabaseAdmin() {
  const sb = getSupabaseAdmin();
  if (!sb) {
    throw new AppError(
      'DB_NOT_CONFIGURED',
      'Database is not configured. Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.',
      503
    );
  }
  return sb;
}

export async function recordAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    await sb.from('audit_logs').insert({
      actor_user_id: params.actorUserId ?? null,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
      details: params.details ?? {},
    });
    return;
  }

  await query(
    `INSERT INTO audit_logs (actor_user_id, action, resource_type, resource_id, ip_address, user_agent, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      params.actorUserId ?? null,
      params.action,
      params.resourceType,
      params.resourceId ?? null,
      params.ipAddress ?? null,
      params.userAgent ?? null,
      JSON.stringify(params.details ?? {}),
    ]
  );
}

export async function createNotification(params: {
  userId: string;
  type?: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  actionUrl?: string;
}): Promise<void> {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    await sb.from('notifications').insert({
      user_id: params.userId,
      type: params.type ?? 'info',
      title: params.title,
      message: params.message,
      action_url: params.actionUrl ?? null,
    });
    return;
  }

  await query(
    `INSERT INTO notifications (user_id, type, title, message, action_url)
     VALUES ($1, $2, $3, $4, $5)`,
    [params.userId, params.type ?? 'info', params.title, params.message, params.actionUrl ?? null]
  );
}

export async function ensureUserProvisioned(params: {
  id: string;
  email: string;
  fullName?: string;
  country?: string;
  emailVerified?: boolean;
}) {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    const { data: userRow, error } = await sb
      .from('users')
      .upsert(
        {
          id: params.id,
          email: params.email.toLowerCase(),
          email_verified: params.emailVerified ?? false,
          last_login_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    if (error) throw new AppError('DB_ERROR', error.message, 500);

    const displayName = params.fullName ?? params.email.split('@')[0];
    await sb
      .from('profiles')
      .upsert(
        {
          user_id: params.id,
          full_name: displayName,
          display_name: displayName,
          country: params.country ?? 'NG',
        },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );

    await sb
      .from('credit_wallets')
      .upsert(
        { user_id: params.id, balance: 50, reserved_balance: 0 },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );

    const { data: existingSub } = await sb
      .from('subscriptions')
      .select('id')
      .eq('user_id', params.id)
      .limit(1)
      .maybeSingle();
    if (!existingSub) {
      await sb.from('subscriptions').insert({
        user_id: params.id,
        plan_tier: 'free',
        status: 'active',
        monthly_price_ngn: 0,
        monthly_credits: 50,
      });
    }
    return userRow;
  }

  return withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO users (id, email, email_verified)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, last_login_at = NOW()
       RETURNING *`,
      [params.id, params.email.toLowerCase(), params.emailVerified ?? false]
    );

    await client.query(
      `INSERT INTO profiles (user_id, full_name, display_name, country)
       VALUES ($1, $2, $2, $3)
       ON CONFLICT (user_id) DO NOTHING`,
      [params.id, params.fullName ?? params.email.split('@')[0], params.country ?? 'NG']
    );

    await client.query(
      `INSERT INTO credit_wallets (user_id, balance, reserved_balance)
       VALUES ($1, 50, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [params.id]
    );

    const subExists = await client.query(
      'SELECT id FROM subscriptions WHERE user_id = $1 LIMIT 1',
      [params.id]
    );
    if (!subExists.rows[0]) {
      await client.query(
        `INSERT INTO subscriptions (user_id, plan_tier, status, monthly_price_ngn, monthly_credits)
         VALUES ($1, 'free', 'active', 0, 50)`,
        [params.id]
      );
    }

    return userRes.rows[0];
  });
}

export async function createProjectRecord(params: {
  userId: string;
  title: string;
  description?: string;
  projectType: ProjectType;
  aspectRatio?: string;
  targetDurationSeconds?: number;
  style?: string;
  targetAudience?: string;
  advertisingConcept?: string;
  brandKitId?: string | null;
  templateId?: string | null;
  directorContext?: Record<string, unknown>;
}) {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    const { data, error } = await sb
      .from('projects')
      .insert({
        user_id: params.userId,
        title: params.title,
        description: params.description ?? '',
        project_type: params.projectType,
        aspect_ratio: params.aspectRatio ?? '16:9',
        target_duration_seconds: params.targetDurationSeconds ?? 30,
        style: params.style ?? 'cinematic',
        target_audience: params.targetAudience ?? null,
        advertising_concept: params.advertisingConcept ?? null,
        brand_kit_id: params.brandKitId ?? null,
        template_id: params.templateId ?? null,
        director_context: params.directorContext ?? {},
      })
      .select('*')
      .single();
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return data;
  }

  const res = await query(
    `INSERT INTO projects (
      user_id, title, description, project_type, aspect_ratio,
      target_duration_seconds, style, target_audience, advertising_concept,
      brand_kit_id, template_id, director_context
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    RETURNING *`,
    [
      params.userId,
      params.title,
      params.description ?? '',
      params.projectType,
      params.aspectRatio ?? '16:9',
      params.targetDurationSeconds ?? 30,
      params.style ?? 'cinematic',
      params.targetAudience ?? null,
      params.advertisingConcept ?? null,
      params.brandKitId ?? null,
      params.templateId ?? null,
      JSON.stringify(params.directorContext ?? {}),
    ]
  );
  return res.rows[0];
}

export async function upsertProjectScenes(projectId: string, scenes: StoryboardSceneInput[]) {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    await sb.from('scenes').delete().eq('project_id', projectId);
    const { data, error } = await sb
      .from('scenes')
      .insert(
        scenes.map((s) => ({
          project_id: projectId,
          scene_number: s.sceneNumber,
          title: s.title,
          description: s.description,
          visual_prompt: s.visualPrompt,
          negative_prompt: s.negativePrompt ?? null,
          voiceover_text: s.voiceoverText,
          duration_seconds: s.durationSeconds,
          transition_type: s.transitionType,
          camera_movement: s.cameraMovement,
        }))
      )
      .select('*');
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return data ?? [];
  }

  return withTransaction(async (client) => {
    await client.query('DELETE FROM scenes WHERE project_id = $1', [projectId]);
    const inserted = [];
    for (const s of scenes) {
      const res = await client.query(
        `INSERT INTO scenes (
          project_id, scene_number, title, description, visual_prompt,
          negative_prompt, voiceover_text, duration_seconds, transition_type, camera_movement
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING *`,
        [
          projectId,
          s.sceneNumber,
          s.title,
          s.description,
          s.visualPrompt,
          s.negativePrompt ?? null,
          s.voiceoverText,
          s.durationSeconds,
          s.transitionType,
          s.cameraMovement,
        ]
      );
      inserted.push(res.rows[0]);
    }
    return inserted;
  });
}

export async function createGenerationJob(params: {
  userId: string;
  projectId?: string | null;
  sceneId?: string | null;
  jobType: JobType;
  providerSlug?: string | null;
  modelSlug?: string | null;
  inputPayload: Record<string, unknown>;
  reservedCredits: number;
}) {
  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    const { data, error } = await sb
      .from('generation_jobs')
      .insert({
        user_id: params.userId,
        project_id: params.projectId ?? null,
        scene_id: params.sceneId ?? null,
        job_type: params.jobType,
        status: 'queued',
        provider_slug: params.providerSlug ?? null,
        model_slug: params.modelSlug ?? null,
        input_payload: params.inputPayload,
        reserved_credits: params.reservedCredits,
      })
      .select('*')
      .single();
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return data;
  }

  const res = await query(
    `INSERT INTO generation_jobs (
      user_id, project_id, scene_id, job_type, status,
      provider_slug, model_slug, input_payload, reserved_credits
    ) VALUES ($1,$2,$3,$4,'queued',$5,$6,$7,$8)
    RETURNING *`,
    [
      params.userId,
      params.projectId ?? null,
      params.sceneId ?? null,
      params.jobType,
      params.providerSlug ?? null,
      params.modelSlug ?? null,
      JSON.stringify(params.inputPayload),
      params.reservedCredits,
    ]
  );
  return res.rows[0];
}

export async function updateGenerationJobStatus(params: {
  jobId: string;
  status: GenerationStatus;
  progress?: number;
  externalJobId?: string | null;
  outputPayload?: Record<string, unknown>;
  actualCredits?: number;
  actualCostUsd?: number;
  errorCode?: string | null;
  errorMessage?: string | null;
}) {
  const isTerminal = ['completed', 'failed', 'cancelled'].includes(params.status);

  if (!process.env.DATABASE_URL) {
    const sb = requireSupabaseAdmin();
    const patch: Record<string, unknown> = {
      status: params.status,
      error_code: params.errorCode ?? null,
      error_message: params.errorMessage ?? null,
    };
    if (params.progress !== undefined) patch.progress = params.progress;
    if (params.externalJobId !== undefined) patch.external_job_id = params.externalJobId;
    if (params.outputPayload !== undefined) patch.output_payload = params.outputPayload;
    if (params.actualCredits !== undefined) patch.actual_credits = params.actualCredits;
    if (params.actualCostUsd !== undefined) patch.actual_cost_usd = params.actualCostUsd;
    if (params.status !== 'queued') patch.started_at = new Date().toISOString();
    if (isTerminal) patch.completed_at = new Date().toISOString();

    const { data, error } = await sb
      .from('generation_jobs')
      .update(patch)
      .eq('id', params.jobId)
      .select('*')
      .single();
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return data;
  }

  const res = await query(
    `UPDATE generation_jobs
     SET status = $2,
         progress = COALESCE($3, progress),
         external_job_id = COALESCE($4, external_job_id),
         output_payload = COALESCE($5::jsonb, output_payload),
         actual_credits = COALESCE($6, actual_credits),
         actual_cost_usd = COALESCE($7, actual_cost_usd),
         error_code = $8,
         error_message = $9,
         started_at = CASE WHEN started_at IS NULL AND $2 NOT IN ('queued') THEN NOW() ELSE started_at END,
         completed_at = CASE WHEN $10 THEN NOW() ELSE completed_at END
     WHERE id = $1
     RETURNING *`,
    [
      params.jobId,
      params.status,
      params.progress ?? null,
      params.externalJobId ?? null,
      params.outputPayload ? JSON.stringify(params.outputPayload) : null,
      params.actualCredits ?? null,
      params.actualCostUsd ?? null,
      params.errorCode ?? null,
      params.errorMessage ?? null,
      isTerminal,
    ]
  );
  return res.rows[0];
}
