import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../../lib/auth";
import {
  createActionFromInsight,
  listActions,
} from "../../../../lib/actions";
import { getInsight, reviewInsight } from "../../../../lib/insights";

export default async function InsightDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reviewed?: string; actioned?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const { id } = await params;
  const query = await searchParams;
  const insight = await getInsight(user.id, id);
  if (!insight) {
    redirect("/portal/insights");
  }

  const relatedActions = (await listActions(user.id)).filter((action) => action.insightId === id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <Link href="/portal/insights" className="text-sm text-cyan-200 hover:text-cyan-100">
          ← Back to insights
        </Link>

        {query.reviewed ? (
          <div className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Insight updated.
          </div>
        ) : null}
        {query.actioned ? (
          <div className="mt-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-3 text-sm text-cyan-100">
            Action created from this insight.
          </div>
        ) : null}

        <header className="mt-6 border-b border-white/10 pb-8">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
              {insight.status.replaceAll("_", " ")}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
              {insight.impact} impact
            </span>
            <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
              {insight.confidence} confidence
            </span>
          </div>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight">{insight.title}</h1>
          {insight.description ? <p className="mt-3 text-slate-300">{insight.description}</p> : null}
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <Metric label="Affected" value={String(insight.affectedCount)} />
          <Metric
            label="Current value"
            value={insight.currentValue === null ? "—" : String(insight.currentValue)}
          />
          <Metric
            label="Baseline"
            value={insight.baselineValue === null ? "—" : String(insight.baselineValue)}
          />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Panel title="Drivers">
            {insight.drivers.length === 0 ? (
              <p className="text-slate-400">No drivers recorded.</p>
            ) : (
              <div className="space-y-3">
                {insight.drivers.map((driver) => (
                  <div
                    key={driver.label}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <span>{driver.label}</span>
                    <span className="text-slate-400">
                      {driver.count} ({Math.round(driver.share * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Evidence">
            {insight.evidence.length === 0 ? (
              <p className="text-slate-400">No evidence attached.</p>
            ) : (
              <div className="space-y-3">
                {insight.evidence.map((item) => (
                  <div
                    key={`${item.type}-${item.label}`}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <p className="text-sm text-slate-400">{item.label}</p>
                    <p className="mt-1 font-medium">{String(item.value)}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        {insight.reviewerNote ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Reviewer note</h2>
            <p className="mt-2 text-slate-300">{insight.reviewerNote}</p>
          </section>
        ) : null}

        {insight.status === "needs_review" ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Review</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <form action={confirmInsightAction}>
                <input type="hidden" name="workspaceId" value={user.id} />
                <input type="hidden" name="insightId" value={insight.id} />
                <button className="rounded-full bg-emerald-300 px-5 py-2 text-sm font-semibold text-slate-950">
                  Confirm
                </button>
              </form>
              <form action={dismissInsightAction}>
                <input type="hidden" name="workspaceId" value={user.id} />
                <input type="hidden" name="insightId" value={insight.id} />
                <button className="rounded-full border border-white/20 px-5 py-2 text-sm font-semibold">
                  Dismiss
                </button>
              </form>
            </div>
          </section>
        ) : null}

        {["needs_review", "confirmed"].includes(insight.status) ? (
          <section className="mt-8 rounded-3xl border border-cyan-300/20 bg-cyan-300/10 p-6">
            <h2 className="text-lg font-semibold">Take action</h2>
            <p className="mt-2 text-slate-300">
              Create a follow-up task and track the outcome after resolution.
            </p>
            <form action={createActionAction} className="mt-4">
              <input type="hidden" name="workspaceId" value={user.id} />
              <input type="hidden" name="insightId" value={insight.id} />
              <input type="hidden" name="ownerEmail" value={user.email} />
              <button className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-950">
                Create action
              </button>
            </form>
          </section>
        ) : null}

        {relatedActions.length > 0 ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Related actions</h2>
            <div className="mt-4 space-y-3">
              {relatedActions.map((action) => (
                <Link
                  key={action.id}
                  href={`/portal/actions/${action.id}`}
                  className="block rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:bg-white/[0.06]"
                >
                  <p className="font-medium">{action.title}</p>
                  <p className="mt-1 text-sm capitalize text-slate-400">
                    {action.status.replaceAll("_", " ")} · {action.priority}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </div>
  );
}

async function confirmInsightAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const insightId = String(formData.get("insightId") ?? "");
  await reviewInsight({ workspaceId, insightId, status: "confirmed" });
  redirect(`/portal/insights/${insightId}?reviewed=1`);
}

async function dismissInsightAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const insightId = String(formData.get("insightId") ?? "");
  await reviewInsight({ workspaceId, insightId, status: "dismissed" });
  redirect(`/portal/insights/${insightId}?reviewed=1`);
}

async function createActionAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const insightId = String(formData.get("insightId") ?? "");
  const ownerEmail = String(formData.get("ownerEmail") ?? "") || undefined;
  const actionId = await createActionFromInsight({ workspaceId, insightId, ownerEmail });
  redirect(`/portal/actions/${actionId}?created=1`);
}
