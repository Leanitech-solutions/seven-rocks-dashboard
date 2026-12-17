import { NextResponse } from 'next/server';
import { db } from '../../../server/db';
import { notifications, tenants } from '../../../server/schema';
import { desc } from 'drizzle-orm';
import { sendEmail } from '../../../lib/email';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;
    const allNotifications = await db.select().from(notifications).orderBy(desc(notifications.sentAt));
    return NextResponse.json(allNotifications);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(STAFF_ROLES);
    if (auth.error) return auth.error;
    const data = await req.json();

    const title = typeof data?.title === 'string' ? data.title.trim() : '';
    const message = typeof data?.message === 'string' ? data.message.trim() : '';
    const targetAudience = typeof data?.targetAudience === 'string' ? data.targetAudience : 'All Tenants';
    const targetValue = typeof data?.targetValue === 'string' ? data.targetValue.trim() : null;

    if (!title || !message) {
      return NextResponse.json({ error: 'Notification title and message are required.' }, { status: 400 });
    }

    // 1. Fetch tenants to resolve email recipients
    const allTenants = await db.select().from(tenants);

    let recipientTenants: typeof allTenants = [];
    if (targetAudience === 'All Tenants') {
      recipientTenants = allTenants.filter(t => t.email && t.email.includes('@'));
    } else if (targetAudience === 'Specific Building') {
      recipientTenants = allTenants.filter(
        t => (!targetValue || t.propertyLocation === targetValue) && t.email && t.email.includes('@')
      );
    } else if (targetAudience === 'Specific Tenant' && targetValue) {
      const targetLower = targetValue.toLowerCase();
      recipientTenants = allTenants.filter(
        t =>
          (t.id === targetValue ||
            t.fullName.toLowerCase() === targetLower ||
            t.email.toLowerCase() === targetLower) &&
          t.email &&
          t.email.includes('@')
      );
    } else if (targetAudience === 'Bulk Tenants' && targetValue) {
      const ids = String(targetValue).split(',').map(s => s.trim());
      recipientTenants = allTenants.filter(t => ids.includes(t.id) && t.email && t.email.includes('@'));
    }

    // 2. Dispatch individually per recipient (protects recipient email privacy — no shared To: header)
    const uniqueEmails = Array.from(new Set(recipientTenants.map(t => t.email.trim().toLowerCase())));
    let dispatchSuccess = true;
    let dispatchError: string | null = null;
    let sentCount = 0;

    if (uniqueEmails.length > 0) {
      const safeHtmlTitle = title.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch] || ch));
      const safeHtmlMessage = message.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch] || ch));

      const emailHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FDFCF7; margin: 0; padding: 24px; color: #1e293b; }
              .card { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #E5E0D8; box-shadow: 0 4px 12px rgba(90, 90, 64, 0.06); }
              .header { border-bottom: 2px solid #5A5A40; padding-bottom: 16px; margin-bottom: 24px; }
              .brand { font-size: 16px; font-weight: 800; color: #5A5A40; letter-spacing: 0.5px; text-transform: uppercase; }
              h2 { color: #2C2C20; font-size: 20px; font-weight: 700; margin: 8px 0 0; }
              .content { font-size: 14px; line-height: 1.6; color: #475569; white-space: pre-wrap; margin: 20px 0; }
              .footer { margin-top: 32px; font-size: 11px; color: #8C8C73; border-top: 1px solid #E5E0D8; padding-top: 16px; text-align: center; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="header">
                <div class="brand">Seven Rocks GmbH</div>
                <h2>${safeHtmlTitle}</h2>
              </div>
              <div class="content">${safeHtmlMessage}</div>
              <div class="footer">
                Official resident alert dispatched via Seven Rocks Operations.<br>
                Seven Rocks GmbH &bull; info@sevenrocksvienna.com
              </div>
            </div>
          </body>
        </html>
      `;

      const sendResults = await Promise.allSettled(
        uniqueEmails.map((recipientEmail) =>
          sendEmail({
            to: recipientEmail,
            subject: `[Seven Rocks Alert] ${title}`,
            html: emailHtml,
            text: `${title}\n\n${message}\n\n— Seven Rocks Property Operations`,
          })
        )
      );

      for (const r of sendResults) {
        if (r.status === 'fulfilled' && r.value?.success) {
          sentCount++;
        } else {
          dispatchSuccess = false;
        }
      }

      if (!dispatchSuccess) {
        dispatchError =
          sentCount > 0
            ? `Delivered to ${sentCount} of ${uniqueEmails.length} email addresses. Remaining deliveries failed.`
            : 'Email SMTP delivery failed — notification saved in log only.';
      }
    }

    // 3. Save notification record with safe allowlisted metadata (let Postgres generate UUID id)
    const inserted = await db
      .insert(notifications)
      .values({
        title,
        message,
        targetAudience,
        targetValue,
        deliveredCount: uniqueEmails.length,
        readCount: 0,
        sentAt: new Date(),
      })
      .returning();

    return NextResponse.json({
      notification: inserted[0],
      ...inserted[0],
      dispatchedCount: sentCount,
      emailDispatchSuccess: dispatchSuccess,
      emailDispatchError: dispatchError,
    });
  } catch (err: any) {
    console.error('Error dispatching notification:', err);
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
