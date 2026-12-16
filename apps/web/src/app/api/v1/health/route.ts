import { providerRegistry } from '@hartitudeh/ai-adapters';
import { query } from '@hartitudeh/db';
import { R2StorageService } from '@hartitudeh/media';
import { jsonOk } from '@/lib/api-response';

export async function GET() {
  let dbHealthy = false;
  try {
    await query('SELECT 1');
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  return jsonOk({
    status: dbHealthy ? 'ok' : 'degraded',
    service: 'hartitudeh-ai-video-platform',
    database: dbHealthy ? 'connected' : 'disconnected',
    storageConfigured: R2StorageService.isConfigured(),
    providers: providerRegistry.getProviderConfigurationStatus(),
    timestamp: new Date().toISOString(),
  });
}
