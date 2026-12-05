import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { appSettings } from '../../../server/schema';
import { eq } from 'drizzle-orm';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const allSettings = await db.select().from(appSettings);
    if (allSettings.length === 0) return NextResponse.json({});
    return NextResponse.json({
      ...allSettings[0],
      enforceGdprAnonymization: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireRoles(['super_admin', 'admin']);
    if (auth.error) return auth.error;

    const data = await req.json();
    // Mandatory Austrian GDPR / DSG erasure enforcement cannot be disabled via API
    const sanitizedData = {
      ...data,
      enforceGdprAnonymization: true,
    };

    const existing = await db.select().from(appSettings);
    let res;
    if (existing.length === 0) {
      res = await db.insert(appSettings).values(sanitizedData).returning();
    } else {
      res = await db
        .update(appSettings)
        .set({ ...sanitizedData, updatedAt: new Date() })
        .where(eq(appSettings.id, existing[0].id))
        .returning();
    }
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
