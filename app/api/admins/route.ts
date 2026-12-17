import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { users } from '../../../server/schema';
import { inArray } from 'drizzle-orm';
import { ADMIN_ROLES, STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireRoles(ADMIN_ROLES);
    if (auth.error) return auth.error;

    const allAdmins = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
        department: users.department,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(inArray(users.role, [...STAFF_ROLES]));

    return NextResponse.json(allAdmins);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
