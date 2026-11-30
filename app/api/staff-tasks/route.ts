import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { staffTasks, users } from '../../../server/schema';
import { desc, eq, and } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { parseSessionCookie, SESSION_COOKIE_NAME } from '../../../lib/auth';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const assignedToId = searchParams.get('assignedToId');
    const status = searchParams.get('status');

    const conditions = [];
    if (assignedToId) conditions.push(eq(staffTasks.assignedToId, assignedToId));
    if (status) conditions.push(eq(staffTasks.status, status));

    const tasks = conditions.length > 0 
      ? await db.select().from(staffTasks).where(and(...conditions)).orderBy(desc(staffTasks.createdAt))
      : await db.select().from(staffTasks).orderBy(desc(staffTasks.createdAt));

    return NextResponse.json(tasks);
  } catch (err: any) {
    console.error('Error fetching staff tasks:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await parseSessionCookie(sessionVal);

    const body = await req.json();
    if (!body.title || !body.title.trim()) {
      return NextResponse.json({ error: 'Task title is required' }, { status: 400 });
    }

    const assignedByName = session?.name || 'Super Admin';
    const assignedById = session?.id || null;

    let assignedToName = body.assignedToName;
    let assignedToEmail = body.assignedToEmail;

    if (body.assignedToId && (!assignedToName || !assignedToEmail)) {
      const staffUser = await db.select().from(users).where(eq(users.id, body.assignedToId));
      if (staffUser.length > 0) {
        assignedToName = assignedToName || staffUser[0].fullName;
        assignedToEmail = assignedToEmail || staffUser[0].email;
      }
    }

    const res = await db.insert(staffTasks).values({
      title: body.title.trim(),
      description: body.description || '',
      department: body.department || 'operations',
      priority: body.priority || 'Medium',
      status: body.status || 'Pending',
      assignedToId: body.assignedToId || null,
      assignedToName: assignedToName || null,
      assignedToEmail: assignedToEmail || null,
      assignedById: assignedById,
      assignedByName: assignedByName,
      dueDate: body.dueDate || null,
      roomNumber: body.roomNumber || null,
      building: body.building || null,
      notes: body.notes || null,
    }).returning();

    return NextResponse.json(res[0]);
  } catch (err: any) {
    console.error('Error creating staff task:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
