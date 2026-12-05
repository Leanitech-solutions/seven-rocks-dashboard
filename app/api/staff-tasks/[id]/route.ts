import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { staffTasks, users } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import { STAFF_ROLES, requireRoles } from '../../../../lib/apiAuth';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    const body = await req.json();

    const updateData: any = {
      updatedAt: new Date(),
    };

    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.description !== undefined) updateData.description = body.description;
    if (body.department !== undefined) updateData.department = body.department;
    if (body.priority !== undefined) updateData.priority = body.priority;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.dueDate !== undefined) updateData.dueDate = body.dueDate || null;
    if (body.roomNumber !== undefined) updateData.roomNumber = body.roomNumber || null;
    if (body.building !== undefined) updateData.building = body.building || null;
    if (body.notes !== undefined) updateData.notes = body.notes || null;

    if (body.assignedToId !== undefined) {
      updateData.assignedToId = body.assignedToId || null;
      if (body.assignedToId) {
        if (body.assignedToName) {
          updateData.assignedToName = body.assignedToName;
        }
        if (body.assignedToEmail) {
          updateData.assignedToEmail = body.assignedToEmail;
        }
        if (!body.assignedToName || !body.assignedToEmail) {
          const staffUser = await db.select().from(users).where(eq(users.id, body.assignedToId));
          if (staffUser.length > 0) {
            updateData.assignedToName = staffUser[0].fullName;
            updateData.assignedToEmail = staffUser[0].email;
          }
        }
      } else {
        updateData.assignedToName = null;
        updateData.assignedToEmail = null;
      }
    }

    const res = await db.update(staffTasks)
      .set(updateData)
      .where(eq(staffTasks.id, id))
      .returning();

    if (!res.length) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    return NextResponse.json(res[0]);
  } catch (err: any) {
    console.error('Error updating staff task:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;

    const { id } = await params;
    await db.delete(staffTasks).where(eq(staffTasks.id, id));
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Error deleting staff task:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
