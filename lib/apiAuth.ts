import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { eq, or } from 'drizzle-orm';
import { db } from '../server/db';
import { tenants, users } from '../server/schema';
import { AuthSession, SESSION_COOKIE_NAME, parseSessionCookie } from './auth';

export const ADMIN_ROLES: readonly AuthSession['role'][] = [
  'super_admin',
  'admin',
  'operations',
  'finance',
];

export const STAFF_ROLES: readonly AuthSession['role'][] = [
  'super_admin',
  'admin',
  'operations',
  'finance',
  'staff',
];

export const BILLING_ROLES: readonly AuthSession['role'][] = [
  'super_admin',
  'admin',
  'finance',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getSession(): Promise<AuthSession | null> {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const parsed = await parseSessionCookie(sessionVal);
    if (!parsed) return null;

    // Synchronize role/department & revoke deleted/inactive staff accounts immediately against DB
    if (parsed.role !== 'tenant' && UUID_REGEX.test(parsed.id)) {
      const rows = await db
        .select({
          id: users.id,
          role: users.role,
          status: users.status,
          department: users.department,
          fullName: users.fullName,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, parsed.id))
        .limit(1);

      if (rows.length === 0 || rows[0].status !== 'active') {
        return null;
      }

      return {
        ...parsed,
        email: rows[0].email || parsed.email,
        name: rows[0].fullName || parsed.name,
        role: (rows[0].role as AuthSession['role']) || parsed.role,
        department: Array.isArray(rows[0].department) ? (rows[0].department as string[]) : [],
      };
    }

    return parsed;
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
