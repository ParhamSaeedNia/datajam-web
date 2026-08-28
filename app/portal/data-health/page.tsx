import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getDataHealthOverview } from "../../../lib/data-health";

export default async function DataHealthPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const health = await getDataHealthOverview(user.id);
  const scoreColor =
    health.score >= 80 ? "text-emerald-200" : health.score >= 60 ? "text-amber-200" : "text-red-200";

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Manage</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Data Health</h1>
              <p className="mt-2 text-slate-300">
                Freshness, identity coverage, dictionary quality, and sync status.
              </p>
            </div>
            <PortalNav active="/portal/data-health" />
          </div>
        </header>

        <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center">
          <p className="text-sm text-slate-400">Overall health score</p>
          <p className={`mt-3 text-6xl font-semibold ${scoreColor}`}>{health.score}</p>
          <p className="mt-3 text-slate-400">
            {health.lastEventAt
              ? `Last event ${new Date(health.lastEventAt).toLocaleString()}`
              : "No events ingested yet"}
          </p>
        </section>

        <section className="mt-8 space-y-3">
          {health.checks.map((check) => (
            <div
              key={check.id}
              className="rounded-3xl border border-white/10 bg-white/[0.04] px-6 py-5"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={check.status} />
                    <h2 className="text-lg font-semibold">{check.label}</h2>
                  </div>
                  <p className="mt-2 text-slate-400">{check.detail}</p>
                </div>
                <p className="text-2xl font-semibold">{check.value}</p>
              </div>
            </div>
          ))}
        </section>

        {health.unknownEventCount > 0 ? (
          <p className="mt-8 text-sm text-slate-500">
            <Link href="/portal/reports" className="text-cyan-200">
              Reports
            </Link>{" "}
            can help you spot which unknown events are most frequent.
          </p>
        ) : null}
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "healthy"
      ? "bg-emerald-300/10 text-emerald-200"
      : status === "warning"
        ? "bg-amber-300/10 text-amber-200"
        : "bg-red-300/10 text-red-200";
  return <span className={`rounded-full px-2 py-1 text-xs capitalize ${styles}`}>{status}</span>;
}
