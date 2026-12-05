import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, parseSessionCookie } from '../../../lib/auth';
import { db } from '../../../server/db';
import { users } from '../../../server/schema';
import { eq } from 'drizzle-orm';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await parseSessionCookie(sessionVal);

    if (!session) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    // For staff users, fetch fresh department and role from DB
    let department = session.department || [];
    let role = session.role;
    if (session.role !== 'tenant') {
      try {
        const rows = await db.select({ department: users.department, role: users.role }).from(users).where(eq(users.id, session.id)).limit(1);
        if (rows.length > 0) {
          if (Array.isArray(rows[0].department)) {
            department = rows[0].department as string[];
          }
          if (rows[0].role) {
            role = rows[0].role as any;
          }
        }
      } catch {}
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        ...session,
        role,
        department,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ authenticated: false, error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
