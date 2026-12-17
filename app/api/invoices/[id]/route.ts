import { NextResponse } from 'next/server';
import { db } from '../../../../server/db';
import { eq, or, and, ilike } from 'drizzle-orm';
import { invoices, tenants, activityLogs } from '../../../../server/schema';
import { BILLING_ROLES, getTenantForSession, requireAuth, requireRoles } from '../../../../lib/apiAuth';
import { getDefaultMonthlyRentForPropertyType, resolveInvoiceDisplayNumber } from '../../../../lib/formatId';
import { getBaoRetentionStatus } from '../../../../lib/baoRetention';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;
    const sessionUser = auth.session;

    const { id: paramId } = await params;
    if (!paramId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }
    const rawId = decodeURIComponent(paramId).trim();
    let data: any = {};
    try {
      data = await req.json();
    } catch {}

    let currentTenant: any = null;
    if (sessionUser.role === 'tenant') {
      currentTenant = await getTenantForSession(sessionUser);
      if (!currentTenant) {
        return NextResponse.json({ error: 'Tenant record not found' }, { status: 403 });
      }
      // Tenants may only submit a Desk Payment Request on their own invoice, never alter amounts, paymentDate, or mark Paid
      if (data.status && data.status !== 'Desk Payment Requested') {
        return NextResponse.json({ error: 'Forbidden: Residents can only request desk payment settlement' }, { status: 403 });
      }
      if (data.amount !== undefined || (data.paymentDate !== undefined && data.paymentDate !== null)) {
        return NextResponse.json({ error: 'Forbidden: Residents cannot alter invoice amounts or settlement dates' }, { status: 403 });
      }
    } else if (!BILLING_ROLES.includes(sessionUser.role)) {
      return NextResponse.json({ error: 'Forbidden: Billing permissions required' }, { status: 403 });
    }

    // 1. Locate existing invoice
    let targetInvoice: any = null;

    if (currentTenant) {
      // Scoped to current tenant
      if (UUID_REGEX.test(rawId)) {
        const found = await db.select().from(invoices).where(
          and(eq(invoices.id, rawId), eq(invoices.tenantId, currentTenant.id))
        ).limit(1);
        if (found.length > 0) targetInvoice = found[0];
      }
      if (!targetInvoice) {
        const found = await db.select().from(invoices).where(
          and(
            eq(invoices.tenantId, currentTenant.id),
            or(
              eq(invoices.invoiceNumber, rawId),
              ilike(invoices.notes, `%${rawId}%`),
              ilike(invoices.description, `%${rawId}%`)
            )
          )
        ).limit(1);
        if (found.length > 0) targetInvoice = found[0];
      }
    } else {
      // Admin / staff lookup
      if (UUID_REGEX.test(rawId)) {
        const found = await db.select().from(invoices).where(eq(invoices.id, rawId)).limit(1);
        if (found.length > 0) targetInvoice = found[0];
      }
      if (!targetInvoice) {
        const found = await db.select().from(invoices).where(
          or(
            eq(invoices.invoiceNumber, rawId),
            ilike(invoices.notes, `%${rawId}%`),
            ilike(invoices.description, `%${rawId}%`)
          )
        ).limit(1);
        if (found.length > 0) targetInvoice = found[0];
      }
    }

    // 2. If not found in invoices table, synthesize and persist for the tenant
    if (!targetInvoice) {
      let targetTenant: any = currentTenant;

      if (!targetTenant && data.tenantId && UUID_REGEX.test(data.tenantId)) {
        const t = await db.select().from(tenants).where(eq(tenants.id, data.tenantId)).limit(1);
        if (t.length > 0) targetTenant = t[0];
      }

      if (!targetTenant) {
        const allTenants = await db.select().from(tenants);
        targetTenant = allTenants.find(t =>
          (t.contractUrl && t.contractUrl.includes(rawId)) ||
          (Array.isArray(t.additionalDocs) && JSON.stringify(t.additionalDocs).includes(rawId))
        ) || null;
      }

      if (targetTenant) {
        const rent = Number(targetTenant.rentAmount) || getDefaultMonthlyRentForPropertyType(targetTenant.propertyType);
        const vat = Math.round(rent * 0.10 * 100) / 100;
        const total = rent + vat;

        const inserted = await db.insert(invoices).values({
          invoiceNumber: !UUID_REGEX.test(rawId) ? rawId : null,
          tenantId: targetTenant.id,
          amount: String(currentTenant ? total : (data.amount ?? total)),
          status: currentTenant ? 'Desk Payment Requested' : (data.status || 'Desk Payment Requested'),
          dueDate: targetTenant.leaseEnd ? String(targetTenant.leaseEnd) : new Date().toISOString().split('T')[0],
          type: 'Standard Invoice',
          description: 'Monthly Serviced Residence Fee',
          rentAmount: String(rent),
          extraPersonSurcharge: '0',
          addOnTotal: '0',
          adminFee: '0',
          depositAmount: '0',
          subtotal: String(rent),
          vatRate: '10',
          vatAmount: String(vat),
          paymentMethod: data.paymentMethod || null,
          paymentDate: currentTenant ? null : (data.paymentDate || null),
          paymentChannel: currentTenant ? 'Desk' : (data.paymentChannel || 'Desk'),
          notes: `Invoice No: ${rawId}`,
        }).returning();

        if (inserted.length > 0) {
          targetInvoice = inserted[0];
        }
      }
    }

    if (!targetInvoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // 3. Apply updates
    const updatePayload: Record<string, any> = {
      updatedAt: new Date(),
    };
    if (data.status !== undefined) updatePayload.status = currentTenant ? 'Desk Payment Requested' : data.status;
    if (data.status === 'Pending' && !currentTenant) {
      updatePayload.paymentDate = null;
      updatePayload.paymentMethod = null;
      updatePayload.paymentChannel = null;
    } else {
      if (data.paymentMethod !== undefined) updatePayload.paymentMethod = data.paymentMethod;
      if (data.paymentDate !== undefined && !currentTenant) updatePayload.paymentDate = data.paymentDate;
      if (data.paymentChannel !== undefined) updatePayload.paymentChannel = currentTenant ? 'Desk' : data.paymentChannel;
    }
    if (data.notes !== undefined && String(data.notes).trim()) {
      const incomingNote = String(data.notes).trim();
      const existingSegments = (targetInvoice.notes || '')
        .split('|')
        .map((s: string) => s.trim())
        .filter((s: string) =>
          s &&
          /^(?:Invoice No|Resident|Tenant|Guest|Room|Suite|Unit|Building|Facility|Sent to Tenant):/i.test(s)
        );
      const preservedPrefix = existingSegments.filter((seg: string) => !incomingNote.includes(seg)).join(' | ');
      updatePayload.notes = preservedPrefix ? `${preservedPrefix} | ${incomingNote}` : incomingNote;
    }
    if (data.amount !== undefined && !currentTenant) updatePayload.amount = String(data.amount);

    const res = await db.update(invoices).set(updatePayload).where(eq(invoices.id, targetInvoice.id)).returning();
    if (!res || res.length === 0) {
      return NextResponse.json({ error: 'Failed to update invoice' }, { status: 500 });
    }

    const updated = res[0];
    const invoiceLabel = resolveInvoiceDisplayNumber(updated);

    // 4. Activity logging
    try {
      let residentName = 'Resident';
      if (updated.tenantId) {
        const t = await db.select({ fullName: tenants.fullName }).from(tenants).where(eq(tenants.id, updated.tenantId));
        if (t.length > 0 && t[0].fullName) residentName = t[0].fullName;
      }

      if (data.status === 'Desk Payment Requested') {
        await db.insert(activityLogs).values({
          type: 'billing',
          user: residentName,
          action: 'Desk Settlement Requested',
          details: `${residentName} submitted a front desk settlement request for Invoice #${invoiceLabel} (€${updated.amount}). Staff confirmation required at reception desk.`,
        });
      } else if (data.status === 'Paid') {
        await db.insert(activityLogs).values({
          type: 'billing',
          user: sessionUser.email || 'Front Desk Staff',
          action: 'Invoice Confirmed Paid',
          details: `Invoice #${invoiceLabel} (€${updated.amount}) for ${residentName} verified and confirmed as PAID via ${data.paymentMethod || 'Desk Terminal'} (${data.paymentChannel || 'Desk'}).`,
        });
      } else if (data.status === 'Pending' && targetInvoice.status !== 'Pending') {
        await db.insert(activityLogs).values({
          type: 'billing',
          user: sessionUser.email || 'Billing Staff',
          action: 'Invoice Reverted to Pending',
          details: `Invoice #${invoiceLabel} (€${updated.amount}) for ${residentName} reverted from ${targetInvoice.status} to Pending by ${sessionUser.email}.`,
        });
      }

      if (data.amount !== undefined && !currentTenant && String(targetInvoice.amount) !== String(updated.amount)) {
        await db.insert(activityLogs).values({
          type: 'billing',
          user: sessionUser.email || 'Staff Admin',
          action: 'Invoice Amount Modified',
          details: `Invoice #${invoiceLabel} amount changed from €${targetInvoice.amount} to €${updated.amount} for ${residentName} by ${sessionUser.email}.`,
        });
      }
    } catch (e) {
      console.error('Failed to log billing activity:', e);
    }

    return NextResponse.json({ ...updated, invoiceNumber: invoiceLabel });
  } catch (error: any) {
    console.error('Invoice update error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireRoles(BILLING_ROLES);
    if (auth.error) return auth.error;

    const { id: paramId } = await params;
    if (!paramId) {
      return NextResponse.json({ error: 'Invoice ID is required' }, { status: 400 });
    }
    const rawId = decodeURIComponent(paramId).trim();

    let foundRows: any[] = [];
    if (UUID_REGEX.test(rawId)) {
      foundRows = await db.select().from(invoices).where(eq(invoices.id, rawId)).limit(1);
    } else {
      foundRows = await db
        .select()
        .from(invoices)
        .where(
          or(
            ilike(invoices.notes, `%${rawId}%`),
            ilike(invoices.description, `%${rawId}%`)
          )
        )
        .limit(1);
    }

    if (!foundRows || foundRows.length === 0) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const targetInvoice = foundRows[0];
    if (targetInvoice.status === 'Paid') {
      const bao = getBaoRetentionStatus(targetInvoice.createdAt || targetInvoice.paymentDate);
      if (bao.protected) {
        return NextResponse.json(
          {
            error: `Statutory Austrian BAO § 132 retention prevents deleting settled fiscal invoices before ${bao.retainUntil}; record an adjustment or credit note instead.`,
            baoRetentionUntil: bao.retainUntil,
          },
          { status: 409 }
        );
      }
    }

    const res = await db
      .delete(invoices)
      .where(eq(invoices.id, targetInvoice.id))
      .returning();

    if (!res || res.length === 0) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    try {
      await db.insert(activityLogs).values({
        type: 'billing',
        user: auth.session.email || 'Staff Admin',
        action: 'Invoice Deleted',
        details: `Invoice #${rawId} (€${res[0].amount}) deleted by ${auth.session.email}.`,
      });
    } catch (e) {
      console.error('Failed to log invoice deletion:', e);
    }

    return NextResponse.json({ success: true, deleted: res[0] });
  } catch (error: any) {
    console.error('Invoice deletion error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
