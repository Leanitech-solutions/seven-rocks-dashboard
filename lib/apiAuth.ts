import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq, or } from 'drizzle-orm';
import { db } from '../server/db';
import { tenants } from '../server/schema';
import { AuthSession, SESSION_COOKIE_NAME, parseSessionCookie } from './auth';

export const STAFF_ROLES: readonly AuthSession['role'][] = [
  'super_admin',
  'admin',
  'operations',
  'finance',
];

export const BILLING_ROLES: readonly AuthSession['role'][] = [
  'super_admin',
  'admin',
  'finance',
];

export async function getSession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return await parseSessionCookie(sessionVal);
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<
  { session: AuthSession; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 }),
    };
  }
  return { session };
}

export async function requireRoles(
  allowedRoles: readonly AuthSession['role'][]
): Promise<{ session: AuthSession; error?: never } | { session?: never; error: NextResponse }> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  if (!allowedRoles.includes(auth.session.role)) {
    return {
      error: NextResponse.json({ error: 'Forbidden: Insufficient permissions' }, { status: 403 }),
    };
  }
  return { session: auth.session };
}

export function isStaffRole(role: AuthSession['role']): boolean {
  return STAFF_ROLES.includes(role);
}

export async function getTenantForSession(session: AuthSession) {
  const rows = await db
    .select()
    .from(tenants)
    .where(or(eq(tenants.userId, session.id), eq(tenants.email, session.email.toLowerCase())))
    .limit(1);
  return rows[0] ?? null;
}
