import { jsonOk } from '@/lib/api-response';
import { AUTH_COOKIE_NAME, REFRESH_COOKIE_NAME } from '@/lib/auth';

export async function POST() {
  const res = jsonOk({ loggedOut: true });
  res.cookies.delete(AUTH_COOKIE_NAME);
  res.cookies.delete(REFRESH_COOKIE_NAME);
  return res;
}
