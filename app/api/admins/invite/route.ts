import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { users } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { sendEmail } from '../../../../lib/email';
import { requireRoles } from '../../../../lib/apiAuth';
import { getAppBaseUrl } from '../../../../lib/appUrl';

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;

    const { email, department, role, fullName } = await req.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const existingUser = await db.select().from(users).where(eq(users.email, email));
    if (existingUser.length > 0) {
      return NextResponse.json({ error: 'User already exists' }, { status: 400 });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const assignedRole = role === 'operations' || role === 'finance' || role === 'admin' ? role : 'admin';
    const defaultName = assignedRole === 'operations' ? 'Operations Admin' : assignedRole === 'finance' ? 'Finance Admin' : 'Administrator';

    const deptList = Array.isArray(department) && department.length > 0 
      ? department 
      : assignedRole === 'operations' 
      ? ['operations'] 
      : assignedRole === 'finance' 
      ? ['finance'] 
      : [];

    await db.insert(users).values({
      email,
      passwordHash: '',
      role: assignedRole,
      fullName: fullName?.trim() || defaultName,
      status: 'pending',
      department: deptList,
      onboardingToken: token,
      onboardingTokenExpiresAt: expiresAt,
    });

    const inviteUrl = `${getAppBaseUrl(req)}/onboard?token=${token}`;

    await sendEmail({
      to: email,
      subject: 'Invitation to manage Seven Rocks GmbH',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 500px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #059669;">Admin Invitation</h2>
          <p>You have been invited to join the Seven Rocks Property Management team as an Administrator.</p>
          <p>Click the link below to set your password and access the dashboard:</p>
          <div style="margin: 24px 0;">
            <a href="${inviteUrl}" style="background-color: #059669; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Accept Invitation & Set Password</a>
          </div>
          <p style="font-size: 13px; color: #64748b;">Or copy this link: <br>${inviteUrl}</p>
        </div>
      `,
    });

    return NextResponse.json({ success: true, message: 'Invitation sent successfully' });
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
