import { NextRequest } from 'next/server';
import { getSupabaseAnon } from '@hartitudeh/db';
import { AppError, ForgotPasswordSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`auth:forgot:${req.headers.get('x-forwarded-for') ?? 'local'}`, 8, 60_000);
    const body = ForgotPasswordSchema.parse(await req.json());

    const supabase = getSupabaseAnon();
    if (!supabase) {
      throw new AppError('AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured.', 503);
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const { error } = await supabase.auth.resetPasswordForEmail(body.email, {
      redirectTo: `${appUrl}/reset-password`,
    });
    if (error) {
      throw new AppError('RESET_FAILED', error.message, 400);
    }

    return jsonOk({ sent: true, message: 'If an account exists, a password reset link has been sent.' });
  } catch (err) {
    return jsonError(err);
  }
}
