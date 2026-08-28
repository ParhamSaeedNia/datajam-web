import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getExploreOverview, listSavedReports, saveExploreReport } from "../../../lib/reports";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const explore = await getExploreOverview(user.id);
  const saved = await listSavedReports(user.id);
  const maxEvents = Math.max(...explore.eventsByDay.map((row) => row.count), 1);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Analyze</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Reports & Explore</h1>
              <p className="mt-2 text-slate-300">
                Event trends, acquisition sources, and the insight-to-action funnel.
              </p>
            </div>
            <PortalNav active="/portal/reports" />
          </div>
        </header>

        {params.saved ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Report snapshot saved.
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <FunnelStat label="Events" value={explore.funnel.events} />
          <FunnelStat label="Customers" value={explore.funnel.customers} />
          <FunnelStat label="Identified" value={explore.funnel.identified} />
          <FunnelStat label="Insights" value={explore.funnel.insights} />
          <FunnelStat label="Actions" value={explore.funnel.actions} />
          <FunnelStat label="Resolved" value={explore.funnel.resolvedActions} />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Panel title="Events (14 days)">
            {explore.eventsByDay.length === 0 ? (
              <p className="text-slate-400">No events in the last 14 days.</p>
            ) : (
              <div className="space-y-2">
                {explore.eventsByDay.map((row) => (
                  <div key={row.date} className="flex items-center gap-3">
                    <span className="w-24 text-xs text-slate-400">{row.date}</span>
                    <div className="h-2 flex-1 rounded-full bg-white/10">
                      <div
                        className="h-2 rounded-full bg-cyan-300"
                        style={{ width: `${Math.max(8, (row.count / maxEvents) * 100)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-sm">{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Top events">
            {explore.topEvents.length === 0 ? (
              <p className="text-slate-400">No events yet.</p>
            ) : (
              <div className="space-y-3">
                {explore.topEvents.map((row) => (
                  <div
                    key={row.eventName}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span>{row.eventName}</span>
                    <span className="font-semibold">{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Panel title="Top traffic sources">
            {explore.topSources.length === 0 ? (
              <p className="text-slate-400">No source data yet.</p>
            ) : (
              <div className="space-y-3">
                {explore.topSources.map((row) => (
                  <div
                    key={row.source}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span className="capitalize">{row.source}</span>
                    <span className="font-semibold">{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Customer growth (14 days)">
            {explore.customerGrowth.length === 0 ? (
              <p className="text-slate-400">No new customers in the last 14 days.</p>
            ) : (
              <div className="space-y-3">
                {explore.customerGrowth.map((row) => (
                  <div
                    key={row.date}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span>{row.date}</span>
                    <span className="font-semibold">+{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <aside className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Save snapshot</h2>
            <p className="mt-2 text-sm text-slate-400">
              Capture the current explore view for later comparison.
            </p>
            <form action={saveReportAction} className="mt-4 space-y-3">
              <input type="hidden" name="workspaceId" value={user.id} />
              <input
                name="name"
                required
                placeholder="Weekly funnel snapshot"
                className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              />
              <button className="rounded-full bg-cyan-300 px-5 py-2 text-sm font-semibold text-slate-950">
                Save report
              </button>
            </form>
          </aside>

          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Saved reports</h2>
            <div className="mt-4 space-y-3">
              {saved.length === 0 ? (
                <p className="text-slate-400">No saved reports yet.</p>
              ) : (
                saved.map((report) => (
                  <Link
                    key={report.id}
                    href={`/portal/reports/${report.id}`}
                    className="block rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:bg-white/[0.06]"
                  >
                    <p className="font-medium">{report.name}</p>
                    <p className="mt-1 text-sm text-slate-400">
                      {report.reportType} · {new Date(report.createdAt).toLocaleString()}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function FunnelStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-5">{children}</div>
    </div>
  );
}

async function saveReportAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const name = String(formData.get("name") ?? "");
  await saveExploreReport({ workspaceId, name });
  redirect("/portal/reports?saved=1");
}
