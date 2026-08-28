import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { listInsights } from "../../../lib/insights";

export default async function InsightsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const insights = await listInsights(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Decide</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Insights</h1>
              <p className="mt-2 text-slate-300">
                Auto-generated signals from customer state and behavior, ready for review.
              </p>
            </div>
            <PortalNav active="/portal/insights" />
          </div>
        </header>

        <section className="space-y-3">
          {insights.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center text-slate-400">
              No insights yet. Ingest events and customer state changes to generate signals.
            </div>
          ) : (
            insights.map((insight) => (
              <Link
                key={insight.id}
                href={`/portal/insights/${insight.id}`}
                className="block rounded-3xl border border-white/10 bg-white/[0.04] px-6 py-5 hover:bg-white/[0.06]"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <StatusBadge status={insight.status} />
                      <ImpactBadge impact={insight.impact} />
                      <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
                        {insight.insightType}
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-semibold">{insight.title}</h2>
                    {insight.description ? (
                      <p className="mt-2 text-slate-400">{insight.description}</p>
                    ) : null}
                  </div>
                  <div className="text-right text-sm text-slate-400">
                    <p className="font-semibold text-white">{insight.affectedCount}</p>
                    <p>affected</p>
                    <p className="mt-2">{new Date(insight.createdAt).toLocaleDateString()}</p>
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

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "needs_review"
      ? "bg-amber-300/10 text-amber-200"
      : status === "confirmed"
        ? "bg-emerald-300/10 text-emerald-200"
        : status === "actioned"
          ? "bg-cyan-300/10 text-cyan-200"
          : "bg-white/10 text-slate-300";
  return (
    <span className={`rounded-full px-2 py-1 capitalize ${styles}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function ImpactBadge({ impact }: { impact: string }) {
  const styles =
    impact === "high"
      ? "bg-red-300/10 text-red-200"
      : impact === "medium"
        ? "bg-amber-300/10 text-amber-200"
        : "bg-white/10 text-slate-300";
  return <span className={`rounded-full px-2 py-1 capitalize ${styles}`}>{impact} impact</span>;
}
