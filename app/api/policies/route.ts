import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { db } from '../../../server/db';
import { policies } from '../../../server/schema';
import { ne, isNull, or } from 'drizzle-orm';
import { SESSION_COOKIE_NAME, parseSessionCookie } from '../../../lib/auth';
import { STAFF_ROLES, requireRoles } from '../../../lib/apiAuth';

export async function GET() {
  try {
    const cookieStore = await cookies();
    const session = await parseSessionCookie(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    const isStaff = Boolean(session && STAFF_ROLES.includes(session.role));

    if (isStaff) {
      const allPolicies = await db.select().from(policies);
      return NextResponse.json(allPolicies);
    }

    // Public / resident callers receive resident-facing FAQs only, never internal staff SOPs
    const residentPolicies = await db
      .select()
      .from(policies)
      .where(or(ne(policies.audience, 'staff'), isNull(policies.audience)));
    return NextResponse.json(residentPolicies);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireRoles(['super_admin', 'admin', 'operations']);
    if (auth.error) return auth.error;
    const data = await req.json();

    const category = typeof data?.category === 'string' ? data.category.trim() : '';
    const question = typeof data?.question === 'string' ? data.question.trim() : '';
    const answer = typeof data?.answer === 'string' ? data.answer.trim() : '';
    const audience = data?.audience === 'staff' ? 'staff' : 'resident';

    if (!category || !question || !answer) {
      return NextResponse.json({ error: 'Category, question, and answer are required.' }, { status: 400 });
    }

    const res = await db
      .insert(policies)
      .values({ category, question, answer, audience })
      .returning();
    return NextResponse.json(res[0]);
  } catch (err: any) {
    return NextResponse.json({ error: 'An unexpected error occurred. Please try again later.' }, { status: 500 });
  }
}
