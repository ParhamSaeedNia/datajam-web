import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../../lib/auth";
import {
  getAction,
  resolveActionWithOutcome,
  updateActionStatus,
} from "../../../../lib/actions";

export default async function ActionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string; resolved?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const { id } = await params;
  const query = await searchParams;
  const action = await getAction(user.id, id);
  if (!action) {
    redirect("/portal/actions");
  }

  const isOpen = ["todo", "in_progress", "waiting"].includes(action.status);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-4xl">
        <Link href="/portal/actions" className="text-sm text-cyan-200 hover:text-cyan-100">
          ← Back to actions
        </Link>

        {query.created ? (
          <div className="mt-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-3 text-sm text-cyan-100">
            Action created.
          </div>
        ) : null}
        {query.updated ? (
          <div className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Status updated.
          </div>
        ) : null}
        {query.resolved ? (
          <div className="mt-4 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Action resolved with outcome recorded.
          </div>
        ) : null}

        <header className="mt-6 border-b border-white/10 pb-8">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
              {action.status.replaceAll("_", " ")}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
              {action.priority}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-1 text-slate-300">{action.source}</span>
          </div>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight">{action.title}</h1>
          {action.description ? <p className="mt-3 text-slate-300">{action.description}</p> : null}
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-400">
            {action.ownerEmail ? <span>Owner: {action.ownerEmail}</span> : null}
            {action.dueAt ? <span>Due {new Date(action.dueAt).toLocaleString()}</span> : null}
            {action.insightId ? (
              <Link href={`/portal/insights/${action.insightId}`} className="text-cyan-200">
                View source insight
              </Link>
            ) : null}
            {action.customerId ? (
              <Link href={`/portal/customers/${action.customerId}`} className="text-cyan-200">
                View customer
              </Link>
            ) : null}
          </div>
        </header>

        {isOpen ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Update status</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {(["in_progress", "waiting", "resolved"] as const).map((status) => (
                <form key={status} action={updateStatusAction}>
                  <input type="hidden" name="workspaceId" value={user.id} />
                  <input type="hidden" name="actionId" value={action.id} />
                  <input type="hidden" name="status" value={status} />
                  <button className="rounded-full border border-white/20 px-4 py-2 text-sm capitalize">
                    {status.replaceAll("_", " ")}
                  </button>
                </form>
              ))}
            </div>
          </section>
        ) : null}

        {action.status === "resolved" && !action.outcome ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Record outcome</h2>
            <form action={resolveActionAction} className="mt-4 space-y-4">
              <input type="hidden" name="workspaceId" value={user.id} />
              <input type="hidden" name="actionId" value={action.id} />
              <input
                name="resolutionCode"
                required
                placeholder="Resolution code (e.g. outreach_sent)"
                className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              />
              <textarea
                name="resolutionNote"
                required
                placeholder="What was done?"
                className="min-h-24 w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              />
              <select
                name="outcomeResult"
                className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              >
                <option value="positive">Positive</option>
                <option value="neutral">Neutral</option>
                <option value="negative">Negative</option>
                <option value="inconclusive">Inconclusive</option>
              </select>
              <textarea
                name="learningNote"
                placeholder="Learning note (optional)"
                className="min-h-20 w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              />
              <button className="rounded-full bg-emerald-300 px-5 py-2 text-sm font-semibold text-slate-950">
                Save outcome
              </button>
            </form>
          </section>
        ) : null}

        {action.outcome ? (
          <section className="mt-8 rounded-3xl border border-emerald-300/20 bg-emerald-300/10 p-6">
            <h2 className="text-lg font-semibold">Outcome & attribution</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-slate-400">Result</p>
                <p className="mt-1 capitalize font-medium">{action.outcome.result}</p>
              </div>
              <div>
                <p className="text-sm text-slate-400">Attribution</p>
                <p className="mt-1 font-medium">{action.outcome.attribution.replaceAll("_", " ")}</p>
              </div>
              <div>
                <p className="text-sm text-slate-400">Baseline metric</p>
                <p className="mt-1 font-medium">
                  {action.outcome.baselineMetric === null ? "—" : action.outcome.baselineMetric}
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-400">Current metric</p>
                <p className="mt-1 font-medium">
                  {action.outcome.currentMetric === null ? "—" : action.outcome.currentMetric}
                </p>
              </div>
            </div>
            {action.outcome.learningNote ? (
              <p className="mt-4 text-slate-300">{action.outcome.learningNote}</p>
            ) : null}
          </section>
        ) : null}

        {action.resolutionNote ? (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-lg font-semibold">Resolution</h2>
            <p className="mt-2 text-sm text-slate-400">{action.resolutionCode}</p>
            <p className="mt-2 text-slate-300">{action.resolutionNote}</p>
          </section>
        ) : null}
      </div>
    </main>
  );
}

async function updateStatusAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const actionId = String(formData.get("actionId") ?? "");
  const status = String(formData.get("status") ?? "");
  await updateActionStatus({ workspaceId, actionId, status });
  redirect(`/portal/actions/${actionId}?updated=1`);
}

async function resolveActionAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const actionId = String(formData.get("actionId") ?? "");
  const resolutionCode = String(formData.get("resolutionCode") ?? "");
  const resolutionNote = String(formData.get("resolutionNote") ?? "");
  const outcomeResult = String(formData.get("outcomeResult") ?? "neutral") as
    | "positive"
    | "neutral"
    | "negative"
    | "inconclusive";
  const learningNote = String(formData.get("learningNote") ?? "") || undefined;
  await resolveActionWithOutcome({
    workspaceId,
    actionId,
    resolutionCode,
    resolutionNote,
    outcomeResult,
    learningNote,
  });
  redirect(`/portal/actions/${actionId}?resolved=1`);
}
