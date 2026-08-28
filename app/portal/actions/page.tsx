import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getActionQueueSummary, listActions } from "../../../lib/actions";

export default async function ActionsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const actions = await listActions(user.id);
  const queue = await getActionQueueSummary(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Act</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Actions</h1>
              <p className="mt-2 text-slate-300">
                Operational follow-ups from insights, with outcomes and learning notes.
              </p>
            </div>
            <PortalNav active="/portal/actions" />
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          <QueueCard label="Open" value={queue.open} />
          <QueueCard label="Overdue" value={queue.overdue} accent />
          <QueueCard label="Due today" value={queue.dueToday} />
        </section>

        <section className="mt-8 space-y-3">
          {actions.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center text-slate-400">
              No actions yet. Create one from an insight in the Insights tab.
            </div>
          ) : (
            actions.map((action) => (
              <Link
                key={action.id}
                href={`/portal/actions/${action.id}`}
                className="block rounded-3xl border border-white/10 bg-white/[0.04] px-6 py-5 hover:bg-white/[0.06]"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
                        {action.status.replaceAll("_", " ")}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
                        {action.priority}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-1 text-slate-300">
                        {action.source}
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-semibold">{action.title}</h2>
                    {action.ownerEmail ? (
                      <p className="mt-1 text-sm text-slate-400">Owner: {action.ownerEmail}</p>
                    ) : null}
                  </div>
                  <div className="text-sm text-slate-400">
                    {action.dueAt ? (
                      <p>Due {new Date(action.dueAt).toLocaleDateString()}</p>
                    ) : (
                      <p>No due date</p>
                    )}
                    <p className="mt-1">{new Date(action.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </Link>
            ))
          )}
        </section>
      </div>
    </main>
  );
}

function QueueCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl border p-5 ${
        accent ? "border-red-300/20 bg-red-300/10" : "border-white/10 bg-white/[0.04]"
      }`}
    >
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}
