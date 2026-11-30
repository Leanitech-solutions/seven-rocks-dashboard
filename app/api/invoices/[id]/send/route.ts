import { NextResponse } from 'next/server';
import { db } from '../../../../../server/db';
import { invoices, tenants, activityLogs } from '../../../../../server/schema';
import { eq, or, ilike } from 'drizzle-orm';
import { sendInvoiceNotificationEmail } from '../../../../../lib/email';
import { formatId } from '../../../../../lib/formatId';
import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, parseSessionCookie } from '../../../../../lib/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies();
    const sessionVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = await parseSessionCookie(sessionVal);

    if (!session || (session.role !== 'admin' && session.role !== 'super_admin' && session.role !== 'operations' && session.role !== 'finance')) {
      return NextResponse.json({ error: 'Unauthorized: Staff permissions required to send invoices' }, { status: 401 });
    }

    const { id: paramId } = await params;
    if (!paramId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }

    const rawId = decodeURIComponent(paramId).trim();

    let bodyData: any = {};
    try {
      bodyData = await req.json();
    } catch {}

    // 1. Locate the invoice
    let targetInvoice: any = null;
    if (UUID_REGEX.test(rawId)) {
      const found = await db.select().from(invoices).where(eq(invoices.id, rawId)).limit(1);
      if (found.length > 0) targetInvoice = found[0];
    }
    if (!targetInvoice) {
      const found = await db.select().from(invoices).where(
        or(
          ilike(invoices.notes, `%${rawId}%`),
          ilike(invoices.description, `%${rawId}%`)
        )
      ).limit(1);
      if (found.length > 0) targetInvoice = found[0];
    }

    if (!targetInvoice) {
      return NextResponse.json({ error: `Invoice "${rawId}" not found in database records` }, { status: 404 });
    }

    // 2. Resolve invoice display number
    let displayInvoiceNumber = targetInvoice.notes?.match(/Invoice No:\s*([^\s|;]+)/i)?.[1]?.trim() || null;
    if (!displayInvoiceNumber && targetInvoice.description) {
      displayInvoiceNumber = targetInvoice.description.match(/Invoice\s+(SR\w+|INV-\w+)/i)?.[1]?.trim() || null;
    }
    if (!displayInvoiceNumber) {
      displayInvoiceNumber = formatId(targetInvoice.id);
    }

    // 3. Resolve tenant details
    let targetTenant: any = null;
    if (targetInvoice.tenantId && UUID_REGEX.test(targetInvoice.tenantId)) {
      const t = await db.select().from(tenants).where(eq(tenants.id, targetInvoice.tenantId)).limit(1);
      if (t.length > 0) targetTenant = t[0];
    }

    // Fallback: match tenant from notes if tenantId was null
    if (!targetTenant && targetInvoice.notes) {
      const resMatch = targetInvoice.notes.match(/(?:Resident|Tenant|Guest):\s*([^|;]+)/i)?.[1]?.trim();
      if (resMatch) {
        const t = await db.select().from(tenants).where(ilike(tenants.fullName, resMatch)).limit(1);
        if (t.length > 0) targetTenant = t[0];
      }
    }

    const toEmail = bodyData.recipientEmail?.trim() || targetTenant?.email?.trim();
    if (!toEmail || !toEmail.includes('@')) {
      return NextResponse.json({
        error: 'Unable to send: No valid recipient email address found for this resident.',
      }, { status: 400 });
    }

    const tenantName = targetTenant?.fullName || targetInvoice.notes?.match(/(?:Resident|Tenant|Guest):\s*([^|;]+)/i)?.[1]?.trim() || 'Resident';

    // 4. Resolve portal link URL
    const hostHeader = req.headers.get('host') || 'localhost:3000';
    const protocol = req.headers.get('x-forwarded-proto') || 'http';
    const origin = req.headers.get('origin') || `${protocol}://${hostHeader}`;
    const portalUrl = `${origin}/portal`;

    // 5. Dispatch email
    const emailResult = await sendInvoiceNotificationEmail({
      toEmail,
      tenantName,
      invoiceId: displayInvoiceNumber,
      amount: Number(targetInvoice.amount),
      dueDate: targetInvoice.dueDate,
      description: targetInvoice.description || undefined,
      portalUrl,
    });

    if (!emailResult.success) {
      return NextResponse.json({
        error: `Failed to dispatch invoice email: ${emailResult.error || 'SMTP delivery failure'}`,
      }, { status: 500 });
    }

    // 6. Update notes to track sent status
    const sentDate = new Date().toISOString().split('T')[0];
    const existingNotes = targetInvoice.notes ? targetInvoice.notes.replace(/\|\s*Sent to Tenant:[^|;]+/gi, '').trim() : '';
    const updatedNotes = existingNotes 
      ? `${existingNotes} | Sent to Tenant: Yes (${sentDate})`
      : `Sent to Tenant: Yes (${sentDate})`;

    await db.update(invoices).set({
      notes: updatedNotes,
      updatedAt: new Date(),
    }).where(eq(invoices.id, targetInvoice.id));

    // 7. Record activity log
    try {
      await db.insert(activityLogs).values({
        type: 'billing',
        action: 'Sent Invoice to Tenant',
        details: `Staff dispatched Invoice #${displayInvoiceNumber} (€${Number(targetInvoice.amount).toFixed(2)}) to ${tenantName} (${toEmail}).`,
        user: session.name || session.email || 'Staff Admin',
      });
    } catch (logErr) {
      console.warn('Activity log record error:', logErr);
    }

    return NextResponse.json({
      success: true,
      message: `Invoice #${displayInvoiceNumber} successfully sent to ${toEmail}.`,
      invoiceId: targetInvoice.id,
      displayInvoiceNumber,
      sentToTenant: true,
      sentToTenantAt: sentDate,
    });
  } catch (err: any) {
    console.error('Send invoice error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error while sending invoice' }, { status: 500 });
  }
}
