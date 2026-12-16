import { NextRequest } from 'next/server';
import { ensureUserProvisioned, getSupabaseAnon, recordAuditLog } from '@hartitudeh/db';
import { AppError, RegisterSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { AUTH_COOKIE_NAME, REFRESH_COOKIE_NAME } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`auth:register:${req.headers.get('x-forwarded-for') ?? 'local'}`, 10, 60_000);
    const body = RegisterSchema.parse(await req.json());

    const supabase = getSupabaseAnon();
    if (!supabase) {
      throw new AppError(
        'AUTH_NOT_CONFIGURED',
        'Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
        503
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3005';
    const { data, error } = await supabase.auth.signUp({
      email: body.email,
      password: body.password,
      options: {
        emailRedirectTo: `${appUrl}/auth/callback`,
        data: {
          full_name: body.fullName,
          country: body.country,
        },
      },
    });

    if (error || !data.user) {
      throw new AppError('REGISTRATION_FAILED', error?.message || 'Could not register user.', 400);
    }

    // Direct DB provisioning if DATABASE_URL is configured; otherwise Supabase trigger on auth.users handles it
    if (process.env.DATABASE_URL) {
      await ensureUserProvisioned({
        id: data.user.id,
        email: body.email,
        fullName: body.fullName,
        country: body.country,
        emailVerified: Boolean(data.user.email_confirmed_at),
      });

      await recordAuditLog({
        actorUserId: data.user.id,
        action: 'auth.register',
        resourceType: 'user',
        resourceId: data.user.id,
        ipAddress: req.headers.get('x-forwarded-for'),
      });
    }

    const res = jsonOk(
      {
        user: {
          id: data.user.id,
          email: data.user.email,
          emailVerified: Boolean(data.user.email_confirmed_at),
        },
        requiresEmailVerification: !data.session,
      },
      201
    );

    if (data.session) {
      res.cookies.set(AUTH_COOKIE_NAME, data.session.access_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: data.session.expires_in,
      });
      res.cookies.set(REFRESH_COOKIE_NAME, data.session.refresh_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return res;
  } catch (err) {
    return jsonError(err);
  }
}
