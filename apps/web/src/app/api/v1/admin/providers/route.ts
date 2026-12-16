import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const [pRes, mRes] = await Promise.all([
        sb.from('ai_providers').select('*').order('priority', { ascending: true }).order('name', { ascending: true }),
        sb.from('ai_models').select('*').order('display_name', { ascending: true }),
      ]);
      return jsonOk({
        providers: pRes.data ?? [],
        models: mRes.data ?? [],
        envConfigured: providerRegistry.getProviderConfigurationStatus(),
      });
    }

    const [providersRes, modelsRes] = await Promise.all([
      query('SELECT * FROM ai_providers ORDER BY priority ASC, name ASC'),
      query('SELECT * FROM ai_models ORDER BY display_name ASC'),
    ]);

    return jsonOk({
      providers: providersRes.rows,
      models: modelsRes.rows,
      envConfigured: providerRegistry.getProviderConfigurationStatus(),
    });
  } catch (err) {
    return jsonError(err);
  }
}
