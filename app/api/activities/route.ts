import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { activityLogs } from '../../../server/schema';
import { desc, notLike, like } from 'drizzle-orm';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

const ALLOWED_ACTIVITY_TYPES = new Set(['tenant', 'billing', 'ticket', 'notification', 'addon']);

export async function GET(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope');

    // Keep compliance audit logs (DSG § 50) separated from the operational activity feed
    if (scope === 'audit') {
      if (auth.session.role !== 'super_admin' && auth.session.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: Audit log access restricted' }, { status: 403 });
      }
      const auditRows = await db
        .select()
        .from(activityLogs)
        .where(like(activityLogs.details, 'DSG § 50 audit:%'))
        .orderBy(desc(activityLogs.timestamp))
        .limit(200);
      return NextResponse.json(auditRows);
    }

    const logs = await db
      .select()
      .from(activityLogs)
      .where(notLike(activityLogs.details, 'DSG § 50 audit:%'))
      .orderBy(desc(activityLogs.timestamp))
      .limit(250);
    return NextResponse.json(logs);
  } catch (err: any) {
    console.error('Failed to fetch activity logs:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const body = await req.json();
    const type = ALLOWED_ACTIVITY_TYPES.has(body?.type) ? body.type : 'tenant';
    const action = typeof body?.action === 'string' ? body.action.trim().slice(0, 160) : '';
    const details = typeof body?.details === 'string' ? body.details.trim().slice(0, 2000) : '';

    if (!action) {
      return NextResponse.json({ error: 'Activity action is required' }, { status: 400 });
    }

    // Derive actor identity strictly from verified server session (never trust browser-supplied user string)
    const actorDisplay = `${auth.session.name || auth.session.email} (${auth.session.email})`;

    const res = await db
      .insert(activityLogs)
      .values({
        type,
        user: actorDisplay,
        action,
        details: details || null,
      })
      .returning();
    return NextResponse.json(res[0]);
  } catch (err: any) {
    console.error('Failed to create activity log:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
