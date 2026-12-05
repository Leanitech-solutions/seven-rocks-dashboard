import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '../../../../../server/db';
import { notifications } from '../../../../../server/schema';
import { getTenantForSession, requireAuth } from '../../../../../lib/apiAuth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const currentTenant = await getTenantForSession(auth.session);
    if (!currentTenant) {
      return NextResponse.json({ error: 'Resident profile not found' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const notificationId = typeof body?.notificationId === 'string' ? body.notificationId.trim() : '';
    if (!UUID_REGEX.test(notificationId)) {
      return NextResponse.json({ error: 'Valid notificationId is required' }, { status: 400 });
    }

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 });
    }

    const notif = rows[0];
    const existingReaders = Array.isArray(notif.readByTenantIds) ? notif.readByTenantIds : [];

    if (!existingReaders.includes(currentTenant.id)) {
      const updatedReaders = [...existingReaders, currentTenant.id];
      await db
        .update(notifications)
        .set({
          readByTenantIds: updatedReaders,
          readCount: updatedReaders.length,
        })
        .where(eq(notifications.id, notificationId));
    }

    return NextResponse.json({ success: true, notificationId });
  } catch (err: any) {
    console.error('Failed to mark notification as read:', err);
    return NextResponse.json({ error: 'Failed to update read status' }, { status: 500 });
  }
}
