import { db } from '../server/db';
import { activityLogs } from '../server/schema';

export interface DsgAccessLogInput {
  actorEmail: string;
  actorRole?: string;
  action: string;
  resource: string;
  subjectId?: string;
}

/**
 * Records a § 50 DSG (Austrian Datenschutzgesetz) PII access or export audit event.
 * Non-fatal if database audit insertion experiences a transient issue so authorized
 * downloads and portal loads remain available.
 */
export async function logDsgAccess(input: DsgAccessLogInput): Promise<void> {
  try {
    const roleTag = input.actorRole ? ` [${input.actorRole}]` : '';
    const subjectTag = input.subjectId ? ` | subject=${input.subjectId}` : '';
    await db.insert(activityLogs).values({
      type: 'tenant',
      user: `${input.actorEmail}${roleTag}`,
      action: input.action,
      details: `DSG § 50 audit: ${input.resource}${subjectTag}`,
    });
  } catch (err) {
    console.error('DSG § 50 audit log failed:', err);
  }
}
