import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { tenants, users } from '../../../../server/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { sendEmail } from '../../../../lib/email';
import { requireRoles } from '../../../../lib/apiAuth';
import { getAppBaseUrl } from '../../../../lib/appUrl';

const ALLOWED_INVITE_ROLES = new Set(['operations', 'finance', 'admin', 'staff']);

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;

    const { email, department, role, fullName } = await req.json();

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
    }

    const [existingUser, existingTenant] = await Promise.all([
      db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1),
      db.select({ id: tenants.id }).from(tenants).where(eq(tenants.email, cleanEmail)).limit(1),
    ]);
    if (existingUser.length > 0 || existingTenant.length > 0) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 400 });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const assignedRole = ALLOWED_INVITE_ROLES.has(role) ? role : 'admin';
    const defaultName =
      assignedRole === 'operations'
        ? 'Operations Admin'
        : assignedRole === 'finance'
        ? 'Finance Admin'
        : assignedRole === 'staff'
        ? 'Operations Staff'
        : 'Administrator';

    const deptList = Array.isArray(department) && department.length > 0
      ? department
      : assignedRole === 'operations'
      ? ['operations']
      : assignedRole === 'finance'
      ? ['finance']
      : assignedRole === 'staff'
      ? ['housekeeping', 'maintenance']
      : [];

    await db.insert(users).values({
      email: cleanEmail,
      passwordHash: '',
      role: assignedRole,
      fullName: fullName?.trim() || defaultName,
      status: 'pending',
      department: deptList,
      onboardingToken: token,
      onboardingTokenExpiresAt: expiresAt,
    });

    const inviteUrl = `${getAppBaseUrl(req)}/onboard?token=${token}`;

    const roleHeading = assignedRole === 'staff' ? 'Staff Portal Invitation' : 'Admin Invitation';
    const roleDescription =
      assignedRole === 'staff'
        ? 'You have been invited to join the Seven Rocks Property Operations team as a Staff Member.'
        : 'You have been invited to join the Seven Rocks Property Management team as an Administrator.';

    const emailResult = await sendEmail({
      to: cleanEmail,
      subject: 'Invitation to join Seven Rocks GmbH Team',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 500px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #059669;">${roleHeading}</h2>
          <p>${roleDescription}</p>
          <p>Click the link below to set your password and access the dashboard:</p>
          <div style="margin: 24px 0;">
            <a href="${inviteUrl}" style="background-color: #059669; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Accept Invitation & Set Password</a>
          </div>
          <p style="font-size: 13px; color: #64748b;">Or copy this link: <br>${inviteUrl}</p>
        </div>
      `,
    });

    if (!emailResult.success) {
      console.error(`Admin/Staff invite email delivery failed for ${cleanEmail}:`, emailResult.error);
      return NextResponse.json({
        success: true,
        emailSent: false,
        message: 'Account created, but invitation email failed to deliver. Check SMTP configuration.',
      });
    }

    return NextResponse.json({ success: true, emailSent: true, message: 'Invitation sent successfully' });
  } catch (err: any) {
    console.error('Admin invite error:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
