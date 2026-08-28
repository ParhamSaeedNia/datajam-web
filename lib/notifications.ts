import { createId } from "./crypto";
import { query } from "./db";

export interface NotificationItem {
  id: string;
  notificationType: string;
  title: string;
  body: string | null;
  linkPath: string | null;
  status: string;
  createdAt: string;
}

export async function createNotification(input: {
  workspaceId: string;
  recipientEmail: string;
  notificationType: string;
  title: string;
  body?: string;
  linkPath?: string;
  metadata?: Record<string, unknown>;
}) {
  const existing = await query<{ id: string }>(
    `
      SELECT id FROM notifications
      WHERE workspace_id = $1
        AND recipient_email = $2
        AND notification_type = $3
        AND title = $4
        AND status = 'unread'
        AND created_at >= now() - interval '24 hours'
      LIMIT 1
    `,
    [input.workspaceId, input.recipientEmail, input.notificationType, input.title],
  );
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const id = createId("ntf");
  await query(
    `
      INSERT INTO notifications (
        id, workspace_id, recipient_email, notification_type, title, body, link_path, metadata
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
    `,
    [
      id,
      input.workspaceId,
      input.recipientEmail,
      input.notificationType,
      input.title,
      input.body ?? null,
      input.linkPath ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
  return id;
}

export async function listNotifications(
  workspaceId: string,
  recipientEmail: string,
  limit = 20,
): Promise<NotificationItem[]> {
  const result = await query<{
    id: string;
    notification_type: string;
    title: string;
    body: string | null;
    link_path: string | null;
    status: string;
    created_at: Date;
  }>(
    `
      SELECT id, notification_type, title, body, link_path, status, created_at
      FROM notifications
      WHERE workspace_id = $1 AND recipient_email = $2
      ORDER BY created_at DESC
      LIMIT $3
    `,
    [workspaceId, recipientEmail, limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    notificationType: row.notification_type,
    title: row.title,
    body: row.body,
    linkPath: row.link_path,
    status: row.status,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function getUnreadNotificationCount(workspaceId: string, recipientEmail: string) {
  const result = await query<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM notifications
      WHERE workspace_id = $1 AND recipient_email = $2 AND status = 'unread'
    `,
    [workspaceId, recipientEmail],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function markNotificationRead(workspaceId: string, notificationId: string) {
  await query(
    `
      UPDATE notifications
      SET status = 'read', read_at = now()
      WHERE workspace_id = $1 AND id = $2
    `,
    [workspaceId, notificationId],
  );
}

export async function markAllNotificationsRead(workspaceId: string, recipientEmail: string) {
  await query(
    `
      UPDATE notifications
      SET status = 'read', read_at = now()
      WHERE workspace_id = $1 AND recipient_email = $2 AND status = 'unread'
    `,
    [workspaceId, recipientEmail],
  );
}
