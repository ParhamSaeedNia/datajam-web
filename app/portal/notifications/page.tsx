import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../../lib/notifications";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ read?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const notifications = await listNotifications(user.id, user.email, 30);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Monitor</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Alerts</h1>
              <p className="mt-2 text-slate-300">
                In-app notifications from insights, risk signals, and automations.
              </p>
            </div>
            <PortalNav active="/portal/notifications" />
          </div>
        </header>

        {params.read ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Notifications updated.
          </div>
        ) : null}

        <div className="mb-6">
          <form action={markAllReadAction}>
            <input type="hidden" name="workspaceId" value={user.id} />
            <input type="hidden" name="recipientEmail" value={user.email} />
            <button className="rounded-full border border-white/20 px-4 py-2 text-sm">
              Mark all read
            </button>
          </form>
        </div>

        <section className="space-y-3">
          {notifications.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center text-slate-400">
              No alerts yet. Automations and insights will create notifications here.
            </div>
          ) : (
            notifications.map((notification) => (
              <div
                key={notification.id}
                className={`rounded-3xl border px-5 py-4 ${
                  notification.status === "unread"
                    ? "border-cyan-300/20 bg-cyan-300/10"
                    : "border-white/10 bg-white/[0.04]"
                }`}
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">
                      {notification.notificationType.replaceAll("_", " ")}
                    </p>
                    <h2 className="mt-2 text-lg font-semibold">{notification.title}</h2>
                    {notification.body ? (
                      <p className="mt-2 text-slate-300">{notification.body}</p>
                    ) : null}
                    <p className="mt-2 text-xs text-slate-500">
                      {new Date(notification.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {notification.linkPath ? (
                      <Link
                        href={notification.linkPath}
                        className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-950"
                      >
                        Open
                      </Link>
                    ) : null}
                    {notification.status === "unread" ? (
                      <form action={markReadAction}>
                        <input type="hidden" name="workspaceId" value={user.id} />
                        <input type="hidden" name="notificationId" value={notification.id} />
                        <button className="rounded-full border border-white/20 px-4 py-2 text-sm">
                          Mark read
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}

async function markReadAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const notificationId = String(formData.get("notificationId") ?? "");
  await markNotificationRead(workspaceId, notificationId);
  redirect("/portal/notifications?read=1");
}

async function markAllReadAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const recipientEmail = String(formData.get("recipientEmail") ?? "");
  await markAllNotificationsRead(workspaceId, recipientEmail);
  redirect("/portal/notifications?read=1");
}
