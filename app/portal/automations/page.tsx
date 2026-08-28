import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import {
  getAutomationSummary,
  listAutomationRuns,
  listAutomations,
  setAutomationStatus,
} from "../../../lib/automations";

export default async function AutomationsPage({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const automations = await listAutomations(user.id);
  const summary = await getAutomationSummary(user.id);
  const runs = await listAutomationRuns(user.id, 12);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Act & Learn</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Automations</h1>
              <p className="mt-2 text-slate-300">
                Guardrailed triggers that create actions and alerts from insights and risk signals.
              </p>
            </div>
            <PortalNav active="/portal/automations" />
          </div>
        </header>

        {params.updated ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Automation updated.
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-3">
          <Stat label="Active" value={summary.active} />
          <Stat label="Runs today" value={summary.runsToday} />
          <Stat label="Skipped today" value={summary.skippedToday} />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.95fr]">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Installed automations</h2>
              <Link href="/portal/playbooks" className="text-sm text-cyan-200">
                Browse playbooks
              </Link>
            </div>
            <div className="mt-5 space-y-3">
              {automations.map((automation) => (
                <div
                  key={automation.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-semibold">{automation.name}</p>
                      <p className="mt-1 text-sm capitalize text-slate-400">
                        {automation.triggerType.replaceAll("_", " ")} · {automation.runCount} runs
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs capitalize ${
                          automation.status === "active"
                            ? "bg-emerald-300/10 text-emerald-200"
                            : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {automation.status}
                      </span>
                      <form action={toggleAutomationAction}>
                        <input type="hidden" name="workspaceId" value={user.id} />
                        <input type="hidden" name="automationId" value={automation.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={automation.status === "active" ? "paused" : "active"}
                        />
                        <button className="rounded-full border border-white/20 px-4 py-1.5 text-sm">
                          {automation.status === "active" ? "Pause" : "Resume"}
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Recent runs</h2>
            <div className="mt-5 space-y-3">
              {runs.length === 0 ? (
                <p className="text-slate-400">Runs appear when triggers fire.</p>
              ) : (
                runs.map((run) => (
                  <div
                    key={run.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <p className="font-medium">{run.automationName}</p>
                    <p className="mt-1 text-sm capitalize text-slate-400">
                      {run.status} · {run.message}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      {new Date(run.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}

async function toggleAutomationAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const automationId = String(formData.get("automationId") ?? "");
  const status = String(formData.get("status") ?? "active") as "active" | "paused";
  await setAutomationStatus({ workspaceId, automationId, status });
  redirect("/portal/automations?updated=1");
}
