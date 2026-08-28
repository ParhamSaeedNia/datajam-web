import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCommandCenterOverview } from "../../../lib/command-center";
import { getCurrentUser } from "../../../lib/auth";

export default async function CommandCenterPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const overview = await getCommandCenterOverview(user.id, user.email);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Monitor</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Command Center</h1>
              <p className="mt-2 text-slate-300">
                Health KPIs, risk signals, and state changes across your customers.
              </p>
            </div>
            <PortalNav active="/portal/command-center" />
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-4">
          <Kpi title="Active (7d)" value={overview.activeCustomers} hint="Seen in last 7 days" />
          <Kpi title="High-risk" value={overview.highRiskCustomers} hint="State engine flagged" accent />
          <Kpi title="Insights to review" value={overview.needsReviewInsights} hint="Needs human review" />
          <Kpi title="Unread alerts" value={overview.unreadNotifications} hint={`${overview.actionQueue.open} open actions`} link="/portal/notifications" />
        </section>

        {overview.topInsight ? (
          <section className="mt-8 rounded-3xl border border-amber-300/20 bg-amber-300/10 p-6">
            <p className="text-sm font-semibold text-amber-200">Top insight</p>
            <h2 className="mt-2 text-2xl font-semibold">{overview.topInsight.title}</h2>
            <p className="mt-2 text-slate-300">{overview.topInsight.description}</p>
            <p className="mt-4 text-sm text-amber-100">
              {overview.topInsight.affectedCount} affected · impact {overview.topInsight.impact}
            </p>
            <Link
              href={`/portal/insights/${overview.topInsight.id}`}
              className="mt-5 inline-flex rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-950"
            >
              Review insight
            </Link>
          </section>
        ) : null}

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Automations</h2>
              <Link href="/portal/automations" className="text-sm text-cyan-200">
                Manage
              </Link>
            </div>
            <div className="mt-4 flex gap-3 text-sm">
              <span className="rounded-full bg-emerald-300/10 px-3 py-1 text-emerald-200">
                {overview.automationSummary.active} active
              </span>
              <span className="rounded-full bg-cyan-300/10 px-3 py-1 text-cyan-200">
                {overview.automationSummary.runsToday} runs today
              </span>
            </div>
            <div className="mt-5 space-y-3">
              {overview.recentAutomationRuns.length === 0 ? (
                <p className="text-slate-400">Automation runs will appear after triggers fire.</p>
              ) : (
                overview.recentAutomationRuns.map((run) => (
                  <div
                    key={run.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <p className="font-medium">{run.automationName}</p>
                    <p className="mt-1 text-sm text-slate-400 capitalize">
                      {run.status} · {run.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Action queue</h2>
              <Link href="/portal/actions" className="text-sm text-cyan-200">
                View all
              </Link>
            </div>
            <div className="mt-4 flex gap-3 text-sm">
              <span className="rounded-full bg-red-300/10 px-3 py-1 text-red-200">
                {overview.actionQueue.overdue} overdue
              </span>
              <span className="rounded-full bg-amber-300/10 px-3 py-1 text-amber-200">
                {overview.actionQueue.dueToday} due today
              </span>
            </div>
            <div className="mt-5 space-y-3">
              {overview.openActions.length === 0 ? (
                <p className="text-slate-400">No open actions. Create one from an insight.</p>
              ) : (
                overview.openActions.map((action) => (
                  <Link
                    key={action.id}
                    href={`/portal/actions/${action.id}`}
                    className="block rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:bg-white/[0.06]"
                  >
                    <p className="font-medium">{action.title}</p>
                    <p className="mt-1 text-sm text-slate-400 capitalize">
                      {action.priority} · {action.status.replaceAll("_", " ")}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Recent state changes</h2>
            <div className="mt-5 space-y-3">
              {overview.recentStateChanges.length === 0 ? (
                <p className="text-slate-400">State history will appear after events are ingested.</p>
              ) : (
                overview.recentStateChanges.map((change) => (
                  <Link
                    key={`${change.customerId}-${change.occurredAt}`}
                    href={`/portal/customers/${change.customerId}`}
                    className="block rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:bg-white/[0.06]"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <p className="font-medium">{change.displayName}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(change.occurredAt).toLocaleString()}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-slate-400">
                      {change.fromState ?? "new"} → {change.toState}
                      {change.riskLevel ? ` · risk ${change.riskLevel}` : ""}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <Link
            href="/portal/data-health"
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 hover:bg-white/[0.06]"
          >
            <p className="text-sm text-slate-400">Data health</p>
            <p className="mt-2 text-3xl font-semibold">{overview.dataHealthScore}</p>
            <p className="mt-2 text-xs text-slate-500">Overall pipeline score</p>
          </Link>
          <Link
            href="/portal/integrations"
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 hover:bg-white/[0.06]"
          >
            <p className="text-sm text-slate-400">Integrations</p>
            <p className="mt-2 text-3xl font-semibold">{overview.integrationSummary.connected}</p>
            <p className="mt-2 text-xs text-slate-500">
              {overview.integrationSummary.errors} errors · {overview.integrationSummary.notConfigured} pending
            </p>
          </Link>
          <Link
            href="/portal/reports"
            className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 hover:bg-white/[0.06]"
          >
            <p className="text-sm text-slate-400">Reports</p>
            <p className="mt-2 text-3xl font-semibold">{overview.totalCustomers}</p>
            <p className="mt-2 text-xs text-slate-500">Explore funnel and trends</p>
          </Link>
        </section>

        <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Customers by journey stage</h2>
            <Link href="/portal/journey" className="text-sm text-cyan-200">
              Journey analytics
            </Link>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {overview.riskByStage.length === 0 ? (
              <p className="text-slate-400">No customer states yet.</p>
            ) : (
              overview.riskByStage.map((item) => (
                <div
                  key={item.stage}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                >
                  <p className="capitalize text-slate-400">{item.stage.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-2xl font-semibold">{item.count}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function Kpi({
  title,
  value,
  hint,
  accent = false,
  link,
}: {
  title: string;
  value: number;
  hint: string;
  accent?: boolean;
  link?: string;
}) {
  const content = (
    <div
      className={`rounded-3xl border p-5 ${
        accent ? "border-red-300/20 bg-red-300/10" : "border-white/10 bg-white/[0.04]"
      }`}
    >
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{hint}</p>
    </div>
  );

  if (link) {
    return (
      <Link href={link} className="block hover:opacity-90">
        {content}
      </Link>
    );
  }

  return content;
}
