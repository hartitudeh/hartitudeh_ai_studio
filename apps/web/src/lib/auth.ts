import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ensureUserProvisioned, getSupabaseAdmin, getSupabaseAnon, query } from '@hartitudeh/db';
import { AppError, type UserRole } from '@hartitudeh/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  status: string;
  emailVerified: boolean;
  accessToken: string;
}

export const AUTH_COOKIE_NAME = 'ht_access_token';
export const REFRESH_COOKIE_NAME = 'ht_refresh_token';

export function createUserSupabaseClient(accessToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}

async function extractAccessToken(req?: NextRequest): Promise<string | null> {
  if (req) {
    const authHeader = req.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    const cookieVal = req.cookies.get(AUTH_COOKIE_NAME)?.value;
    if (cookieVal) return cookieVal;
  }
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
}

export async function requireAuth(req?: NextRequest): Promise<AuthenticatedUser> {
  const token = await extractAccessToken(req);
  if (!token) {
    throw new AppError('UNAUTHORIZED', 'Authentication required. Please log in.', 401);
  }

  const supabase = getSupabaseAdmin() ?? getSupabaseAnon();
  if (!supabase) {
    throw new AppError(
      'AUTH_NOT_CONFIGURED',
      'Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
      503
    );
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user || !data.user.email) {
    throw new AppError('UNAUTHORIZED', 'Invalid or expired session token.', 401);
  }

  if (process.env.DATABASE_URL) {
    const dbUser = await ensureUserProvisioned({
      id: data.user.id,
      email: data.user.email,
      fullName: (data.user.user_metadata?.full_name as string | undefined) ?? undefined,
      country: (data.user.user_metadata?.country as string | undefined) ?? 'NG',
      emailVerified: Boolean(data.user.email_confirmed_at),
    });

    if (dbUser.status === 'suspended') {
      throw new AppError('ACCOUNT_SUSPENDED', 'Your account has been suspended. Contact support.', 403);
    }
    if (dbUser.status === 'deleted') {
      throw new AppError('ACCOUNT_DELETED', 'This account is no longer active.', 403);
    }

    return {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role as UserRole,
      status: dbUser.status,
      emailVerified: Boolean(dbUser.email_verified),
      accessToken: token,
    };
  }

  // Fallback via Supabase user-scoped RLS client when DATABASE_URL is not configured locally
  const userClient = createUserSupabaseClient(token);
  const { data: userRow } = userClient
    ? await userClient.from('users').select('role, status, email_verified').eq('id', data.user.id).maybeSingle()
    : { data: null };

  if (userRow?.status === 'suspended') {
    throw new AppError('ACCOUNT_SUSPENDED', 'Your account has been suspended. Contact support.', 403);
  }

  return {
    id: data.user.id,
    email: data.user.email,
    role: (userRow?.role as UserRole) ?? 'user',
    status: userRow?.status ?? 'active',
    emailVerified: Boolean(userRow?.email_verified ?? data.user.email_confirmed_at),
    accessToken: token,
  };
}

export async function requireAdmin(req?: NextRequest): Promise<AuthenticatedUser> {
  const user = await requireAuth(req);
  if (user.role !== 'admin' && user.role !== 'super_admin') {
    if (process.env.DATABASE_URL) {
      const adminRow = await query('SELECT id FROM admin_users WHERE user_id = $1', [user.id]);
      if (adminRow.rows[0]) return user;
    }
    throw new AppError('FORBIDDEN', 'Administrator privileges required.', 403);
  }
  return user;
}
