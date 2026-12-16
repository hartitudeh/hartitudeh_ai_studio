import { NextRequest } from 'next/server';
import { ensureUserProvisioned, getSupabaseAnon, recordAuditLog } from '@hartitudeh/db';
import { AppError, LoginSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { AUTH_COOKIE_NAME, REFRESH_COOKIE_NAME, createUserSupabaseClient } from '@/lib/auth';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    enforceRateLimit(`auth:login:${req.headers.get('x-forwarded-for') ?? 'local'}`, 20, 60_000);
    const body = LoginSchema.parse(await req.json());

    const supabase = getSupabaseAnon();
    if (!supabase) {
      throw new AppError(
        'AUTH_NOT_CONFIGURED',
        'Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
        503
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error || !data.session || !data.user) {
      throw new AppError('INVALID_CREDENTIALS', error?.message || 'Invalid email or password.', 401);
    }

    let role = 'user';
    let status = 'active';
    const email = data.user.email ?? body.email;

    if (process.env.DATABASE_URL) {
      const dbUser = await ensureUserProvisioned({
        id: data.user.id,
        email,
        fullName: (data.user.user_metadata?.full_name as string | undefined) ?? undefined,
        emailVerified: Boolean(data.user.email_confirmed_at),
      });
      role = dbUser.role;
      status = dbUser.status;

      await recordAuditLog({
        actorUserId: dbUser.id,
        action: 'auth.login',
        resourceType: 'user',
        resourceId: dbUser.id,
        ipAddress: req.headers.get('x-forwarded-for'),
      });
    } else {
      const userClient = createUserSupabaseClient(data.session.access_token);
      const { data: userRow } = userClient
        ? await userClient.from('users').select('role, status').eq('id', data.user.id).maybeSingle()
        : { data: null };
      if (userRow) {
        role = userRow.role;
        status = userRow.status;
      }
    }

    if (status === 'suspended') {
      throw new AppError('ACCOUNT_SUSPENDED', 'Your account has been suspended.', 403);
    }

    const res = jsonOk({
      user: {
        id: data.user.id,
        email,
        role,
      },
    });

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

    return res;
  } catch (err) {
    return jsonError(err);
  }
}
