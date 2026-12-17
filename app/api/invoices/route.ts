import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { invoices, tenants } from '../../../server/schema';
import { eq, or, ilike } from 'drizzle-orm';
import { sendInvoiceNotificationEmail } from '../../../lib/email';
import { formatId, resolveInvoiceDisplayNumber } from '../../../lib/formatId';
import { BILLING_ROLES, getTenantForSession, isStaffRole, requireAuth, requireRoles } from '../../../lib/apiAuth';
import { getAppBaseUrl } from '../../../lib/appUrl';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isValidUUID(val: any): boolean {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

export async function GET() {
  try {
    const auth = await requireAuth();
    if (auth.error) return auth.error;

    const baseQuery = db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        tenantId: invoices.tenantId,
        amount: invoices.amount,
        status: invoices.status,
        dueDate: invoices.dueDate,
        type: invoices.type,
        description: invoices.description,
        rentAmount: invoices.rentAmount,
        extraPersonSurcharge: invoices.extraPersonSurcharge,
        addOnTotal: invoices.addOnTotal,
        adminFee: invoices.adminFee,
        depositAmount: invoices.depositAmount,
        subtotal: invoices.subtotal,
        vatRate: invoices.vatRate,
        vatAmount: invoices.vatAmount,
        paymentMethod: invoices.paymentMethod,
        paymentDate: invoices.paymentDate,
        paymentChannel: invoices.paymentChannel,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
        tenantName: tenants.fullName,
        roomNumber: tenants.roomNumber,
        building: tenants.propertyLocation,
      })
      .from(invoices)
      .leftJoin(tenants, eq(invoices.tenantId, tenants.id));

    let rows;
    if (isStaffRole(auth.session.role)) {
      rows = await baseQuery;
    } else {
      const currentTenant = await getTenantForSession(auth.session);
      if (!currentTenant) {
        return NextResponse.json([]);
      }
      rows = await baseQuery.where(eq(invoices.tenantId, currentTenant.id));
    }

    // Enrich rows with human invoice number and fallback tenant details if stored in notes
    const enriched = rows.map(r => {
      let resolvedTenantName = r.tenantName;
      let resolvedRoomNumber = r.roomNumber;
      let resolvedBuilding = r.building;
      let invoiceNumber: string | null = r.invoiceNumber || null;

      if (r.notes) {
        if (!invoiceNumber) {
          const invMatch = r.notes.match(/Invoice No:\s*([^\s|;]+)/i);
          if (invMatch) invoiceNumber = invMatch[1].trim();
        }

        if (!resolvedTenantName) {
          const resMatch = r.notes.match(/(?:Resident|Tenant|Guest):\s*([^|;]+)/i);
          if (resMatch) resolvedTenantName = resMatch[1].trim();
        }
        if (!resolvedRoomNumber) {
          const roomMatch = r.notes.match(/(?:Room|Suite|Unit):\s*([^|;]+)/i);
          if (roomMatch) resolvedRoomNumber = roomMatch[1].trim();
        }
        if (!resolvedBuilding) {
          const bldMatch = r.notes.match(/(?:Building|Facility):\s*([^|;]+)/i);
          if (bldMatch) resolvedBuilding = bldMatch[1].trim();
        }
      }

      if (!invoiceNumber && r.description) {
        const descInvMatch = r.description.match(/Invoice\s+(SR\w+|INV-\w+)/i);
        if (descInvMatch) invoiceNumber = descInvMatch[1].trim();
      }

      // Check if this was a generated invoice from Document Generator (e.g. Standard Invoice or SR2026 prefix)
      const isGenerated = Boolean(
        invoiceNumber?.startsWith('SR') || 
        r.type === 'Standard Invoice' || 
        (r.notes && r.notes.includes('Invoice No: SR'))
      );

      const sentMatch = r.notes?.match(/Sent to Tenant:\s*([^|;]+)/i);
      const sentToTenant = Boolean(sentMatch && !sentMatch[1].toLowerCase().includes('no'));
      const sentToTenantAt = sentMatch ? sentMatch[1].trim() : undefined;

      if (!resolvedTenantName && isGenerated) {
        resolvedTenantName = 'Walk-In / Unassigned';
        resolvedRoomNumber = resolvedRoomNumber || 'Unassigned';
        resolvedBuilding = resolvedBuilding || 'Seven Rocks';
      }

      const displayNumber = resolveInvoiceDisplayNumber({
        id: r.id,
        invoiceNumber,
        notes: r.notes,
        description: r.description,
      });

      return {
        ...r,
        tenantName: resolvedTenantName || null,
        roomNumber: resolvedRoomNumber || null,
        building: resolvedBuilding || null,
        invoiceNumber: invoiceNumber || displayNumber,
        isGenerated,
        sentToTenant,
        sentToTenantAt,
      };
    });

    return NextResponse.json(enriched);
  } catch (error: any) {
    console.error('Invoice fetch error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(BILLING_ROLES);
    if (auth.error) return auth.error;

    const data = await req.json();

    // 1. Identify human-readable invoice number (or generate a unique SR number)
    const rawCustomNo = data.invoiceNumber || (data.id && !isValidUUID(data.id) ? String(data.id).trim() : null);
    const customInvoiceNumber = rawCustomNo
      ? String(rawCustomNo).trim()
      : `SR${new Date().getFullYear()}${String(Math.floor(10000 + Math.random() * 90000))}`;

    // Enforce duplicate prevention on human invoice number
    if (customInvoiceNumber) {
      const dupes = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          or(
            ilike(invoices.invoiceNumber, customInvoiceNumber),
            ilike(invoices.notes, `%Invoice No: ${customInvoiceNumber}%`)
          )
        )
        .limit(1);
      if (dupes.length > 0) {
        return NextResponse.json(
          { error: `Invoice number "${customInvoiceNumber}" already exists.` },
          { status: 409 }
        );
      }
    }

    // 2. Format notes, appending invoice number and resident metadata if provided
    let finalNotes: string | null = null;
    const metaParts: string[] = [];

    if (customInvoiceNumber) {
      metaParts.push(`Invoice No: ${customInvoiceNumber}`);
    }
    if (data.tenantName && String(data.tenantName).trim()) {
      metaParts.push(`Resident: ${String(data.tenantName).trim()}`);
    }
    if (data.roomNumber && String(data.roomNumber).trim()) {
      metaParts.push(`Room: ${String(data.roomNumber).trim()}`);
    }
    if (data.building && String(data.building).trim()) {
      metaParts.push(`Building: ${String(data.building).trim()}`);
    }

    if (data.notes && String(data.notes).trim()) {
      const existing = String(data.notes).trim();
      // Only append parts not already in existing notes
      const filteredParts = metaParts.filter(p => !existing.includes(p));
      finalNotes = filteredParts.length > 0 ? `${filteredParts.join(' | ')} | ${existing}` : existing;
    } else if (metaParts.length > 0) {
      finalNotes = metaParts.join(' | ');
    }

    // 3. Validate tenantId (must be a valid UUID and must exist in tenants table)
    let validTenantId: string | null = null;
    if (isValidUUID(data.tenantId)) {
      const existingTenant = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, data.tenantId.trim()))
        .limit(1);
      if (existingTenant.length > 0) {
        validTenantId = existingTenant[0].id;
      }
    }

    // 4. Reconcile subtotal, VAT rate, VAT amount, and grand total safely
    const parseMonetary = (v: any, fallback = 0): number => {
      if (v === undefined || v === null || v === '') return fallback;
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.-]/g, ''));
      return isNaN(n) ? fallback : n;
    };

    const rentNum = parseMonetary(data.rentAmount, 0);
    const extraNum = parseMonetary(data.extraPersonSurcharge, 0);
    const addOnNum = parseMonetary(data.addOnTotal, 0);
    const adminNum = parseMonetary(data.adminFee, 0);
    const depositNum = parseMonetary(data.depositAmount, 0);
    const componentSum = Number((rentNum + extraNum + addOnNum + adminNum + depositNum).toFixed(2));

    const explicitSubtotal = data.subtotal !== undefined && data.subtotal !== null ? parseMonetary(data.subtotal, 0) : null;
    const subtotalNum =
      explicitSubtotal !== null && (componentSum === 0 || Math.abs(explicitSubtotal - componentSum) <= 0.05)
        ? explicitSubtotal
        : componentSum > 0
        ? componentSum
        : parseMonetary(data.amount ?? data.totalAmount, 0);

    let vatAmountNum =
      data.vatAmount !== undefined && data.vatAmount !== null ? parseMonetary(data.vatAmount, 0) : 0;
    let vatRateNum =
      data.vatRate !== undefined && data.vatRate !== null ? parseMonetary(data.vatRate, 0) : 10;

    if (vatRateNum === 0 && vatAmountNum > 0 && subtotalNum > 0) {
      vatRateNum = Number(((vatAmountNum / subtotalNum) * 100).toFixed(1));
    } else if (data.vatAmount === undefined && vatRateNum > 0 && subtotalNum > 0) {
      vatAmountNum = Number(((subtotalNum * vatRateNum) / 100).toFixed(2));
    }

    const extraTaxesNum = parseMonetary(data.extraTaxes, 0);
    const computedGrandTotal = Number((subtotalNum + vatAmountNum + extraTaxesNum).toFixed(2));
    const parsedIncomingAmount = parseMonetary(data.amount ?? data.totalAmount, computedGrandTotal);
    const finalTotalNum = computedGrandTotal > 0 ? computedGrandTotal : parsedIncomingAmount;

    const amountStr = finalTotalNum.toFixed(2);
    const dueDate = data.dueDate || data.date || new Date().toISOString().split('T')[0];
    const type = data.type || 'Standard Invoice';
    const status = data.status || 'Pending';
    const description = data.description || (customInvoiceNumber ? `Invoice ${customInvoiceNumber}` : null);

    const rentAmountStr = data.rentAmount !== undefined ? rentNum.toFixed(2) : (componentSum > 0 ? rentNum.toFixed(2) : subtotalNum.toFixed(2));
    const extraPersonSurchargeStr = extraNum.toFixed(2);
    const addOnTotalStr = addOnNum.toFixed(2);
    const adminFeeStr = adminNum.toFixed(2);
    const depositAmountStr = depositNum.toFixed(2);
    const subtotalStr = subtotalNum.toFixed(2);
    const vatRateStr = String(vatRateNum);
    const vatAmountStr = vatAmountNum.toFixed(2);

    // 6. Build clean insert payload containing strictly valid schema columns
    const insertPayload: any = {
      invoiceNumber: customInvoiceNumber,
      tenantId: validTenantId,
      amount: amountStr,
      status,
      dueDate,
      type,
      description,
      rentAmount: rentAmountStr,
      extraPersonSurcharge: extraPersonSurchargeStr,
      addOnTotal: addOnTotalStr,
      adminFee: adminFeeStr,
      depositAmount: depositAmountStr,
      subtotal: subtotalStr,
      vatRate: vatRateStr,
      vatAmount: vatAmountStr,
      paymentMethod: data.paymentMethod || null,
      paymentDate: data.paymentDate || null,
      paymentChannel: data.paymentChannel || null,
      notes: finalNotes,
    };

    // If a valid UUID was explicitly supplied for id, use it; otherwise PostgreSQL defaultRandom() will generate one
    if (isValidUUID(data.id)) {
      insertPayload.id = data.id.trim();
    }

    const res = await db.insert(invoices).values(insertPayload).returning();
    const newInvoice = res[0];

    // 7. Send tenant email notification ONLY if explicitly requested via data.sendToTenant (do not auto-send upon generation)
    let wasSentToTenant = false;
    let sentToTenantAt: string | undefined = undefined;

    if (data.sendToTenant === true && newInvoice && newInvoice.tenantId) {
      try {
        const tenantRes = await db.select().from(tenants).where(eq(tenants.id, newInvoice.tenantId));
        if (tenantRes.length > 0) {
          const tenant = tenantRes[0];
          const origin = getAppBaseUrl(req);

          const emailRes = await sendInvoiceNotificationEmail({
            toEmail: tenant.email,
            tenantName: tenant.fullName,
            invoiceId: customInvoiceNumber || formatId(newInvoice.id),
            amount: newInvoice.amount,
            dueDate: newInvoice.dueDate,
            description: newInvoice.description || undefined,
            portalUrl: `${origin}/portal`,
          }).catch(err => {
            console.error('Failed to send invoice email:', err);
            return { success: false, error: String(err) };
          });

          if (emailRes && emailRes.success) {
            wasSentToTenant = true;
            sentToTenantAt = new Date().toISOString().split('T')[0];
            const updatedNotes = finalNotes ? `${finalNotes} | Sent to Tenant: Yes (${sentToTenantAt})` : `Sent to Tenant: Yes (${sentToTenantAt})`;
            await db.update(invoices).set({ notes: updatedNotes }).where(eq(invoices.id, newInvoice.id));
          }
        }
      } catch (emailErr) {
        console.error('Email dispatch error:', emailErr);
      }
    }

    const enrichedNewInvoice = {
      ...newInvoice,
      tenantName: (data.tenantName && String(data.tenantName).trim()) || null,
      roomNumber: (data.roomNumber && String(data.roomNumber).trim()) || null,
      building: (data.building && String(data.building).trim()) || null,
      invoiceNumber: customInvoiceNumber,
      isGenerated: Boolean(data.isGenerated || customInvoiceNumber?.startsWith('SR') || data.type === 'Standard Invoice'),
      sentToTenant: wasSentToTenant,
      sentToTenantAt,
    };

    return NextResponse.json(enrichedNewInvoice);
  } catch (error: any) {
    console.error('Invoice creation error:', error);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

