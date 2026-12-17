import { NextResponse } from 'next/server';
import { verifyEmailTransport, sendEmail } from '../../../../lib/email';
import { requireRoles } from '../../../../lib/apiAuth';

export async function GET() {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;

    const status = await verifyEmailTransport();
    if (!status.verified) {
      console.error('Email transport verification failed:', status.error);
    }
    return NextResponse.json({
      success: true,
      emailStatus: {
        verified: status.verified,
        type: status.type,
        user: status.user,
        error: status.verified ? undefined : 'SMTP authentication or connection verification failed.',
      },
    });
  } catch (error: any) {
    console.error('Email status check failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to check email transport status.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(['super_admin']);
    if (auth.error) return auth.error;

    const body = await req.json().catch(() => ({}));
    const to = body.to || process.env.GOOGLE_EMAIL || process.env.SMTP_USER;

    if (!to) {
      return NextResponse.json(
        {
          error: 'Recipient email is required (provide { "to": "email@example.com" } in request body or set GOOGLE_EMAIL)',
        },
        { status: 400 }
      );
    }

    const result = await sendEmail({
      to,
      subject: 'Test Email from Seven Rocks GmbH',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 500px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #059669;">Seven Rocks Mailer Test</h2>
          <p>This is a test email dispatched from the Seven Rocks platform via Nodemailer.</p>
          <p><strong>Status:</strong> Nodemailer email dispatch is operational!</p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
          <small style="color: #64748b;">Dispatched at: ${new Date().toISOString()}</small>
        </div>
      `,
      text: `Seven Rocks Mailer Test\n\nThis is a test email dispatched from the Seven Rocks platform via Nodemailer.\nDispatched at: ${new Date().toISOString()}`,
    });

    if (!result.success) {
      console.error('Test email dispatch failed:', result.error);
    }

    return NextResponse.json({
      success: result.success,
      recipient: to,
      messageId: result.messageId,
      error: result.success ? undefined : 'Failed to deliver test email. Verify SMTP credentials.',
    });
  } catch (error: any) {
    console.error('Failed to send test email:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to send test email.',
      },
      { status: 500 }
    );
  }
}
