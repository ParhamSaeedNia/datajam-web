import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getJourneyOverview } from "../../../lib/journey";

export default async function JourneyPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const journey = await getJourneyOverview(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Understand</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Journey</h1>
              <p className="mt-2 text-slate-300">
                Page flows, stage distribution, and session retention from tracked events.
              </p>
            </div>
            <PortalNav active="/portal/journey" />
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-2">
          <Panel title="Top pages">
            {journey.topPages.length === 0 ? (
              <p className="text-slate-400">No page views yet.</p>
            ) : (
              <div className="space-y-3">
                {journey.topPages.map((page) => (
                  <div
                    key={page.path}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span className="font-medium">{page.path}</span>
                    <span className="text-sm text-slate-400">
                      {page.views} views · {page.uniqueVisitors} visitors
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Top transitions">
            {journey.topTransitions.length === 0 ? (
              <p className="text-slate-400">No path transitions yet.</p>
            ) : (
              <div className="space-y-3">
                {journey.topTransitions.map((transition) => (
                  <div
                    key={`${transition.from}-${transition.to}`}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <p className="font-medium">
                      {transition.from} → {transition.to}
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      {transition.count} transitions · {Math.round(transition.dropOffRate * 100)}% drop-off
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Panel title="Customers by stage">
            {journey.stageCounts.length === 0 ? (
              <p className="text-slate-400">No customer states yet.</p>
            ) : (
              <div className="space-y-3">
                {journey.stageCounts.map((stage) => (
                  <div
                    key={stage.stage}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span className="capitalize">{stage.stage.replaceAll("_", " ")}</span>
                    <span className="font-semibold">{stage.count}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Session retention">
            {journey.retentionBySession.length === 0 ? (
              <p className="text-slate-400">Retention appears after multi-session customers exist.</p>
            ) : (
              <div className="space-y-3">
                {journey.retentionBySession.map((row) => (
                  <div
                    key={row.sessionNumber}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span>Session {row.sessionNumber}</span>
                    <span className="font-semibold">{row.customers} customers</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <p className="mt-8 text-sm text-slate-500">
          <Link href="/portal/command-center" className="text-cyan-200">
            Command Center
          </Link>{" "}
          surfaces journey stage counts alongside insights and actions.
        </p>
      </div>
    </main>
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
