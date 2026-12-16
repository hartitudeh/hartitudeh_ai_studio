import { NextRequest } from 'next/server';
import { providerRegistry } from '@hartitudeh/ai-adapters';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAuth(req);
    const configured = Boolean(process.env.HEYGEN_API_KEY);
    if (!configured) {
      return jsonOk({
        configured: false,
        avatars: [],
        message: 'Set HEYGEN_API_KEY to load your live HeyGen studio presenter catalog.',
      });
    }
    const avatars = await providerRegistry.heygen.listAvatars();
    return jsonOk({ configured: true, avatars });
  } catch (err) {
    return jsonError(err);
  }
}
