import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getIntegrationSummary, listIntegrations } from "../../../lib/integrations";

export default async function IntegrationsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const integrations = await listIntegrations(user.id);
  const summary = await getIntegrationSummary(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Manage</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Integrations</h1>
              <p className="mt-2 text-slate-300">
                Connected data sources powering analytics, state, and insights.
              </p>
            </div>
            <PortalNav active="/portal/integrations" />
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-3">
          <Stat label="Connected" value={summary.connected} />
          <Stat label="Needs setup" value={summary.notConfigured} />
          <Stat label="Errors" value={summary.errors} accent={summary.errors > 0} />
        </section>

        <section className="mt-8 space-y-4">
          {integrations.map((integration) => (
            <div
              key={integration.id}
              className="rounded-3xl border border-white/10 bg-white/[0.04] px-6 py-5"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={integration.status} />
                    <h2 className="text-xl font-semibold">{integration.label}</h2>
                  </div>
                  <p className="mt-2 text-slate-400">{integration.description}</p>
                  {integration.lastError ? (
                    <p className="mt-2 text-sm text-red-200">{integration.lastError}</p>
                  ) : null}
                </div>
                <div className="text-right text-sm text-slate-400">
                  <p className="text-lg font-semibold text-white">
                    {integration.recordCount.toLocaleString()}
                  </p>
                  <p>records</p>
                  <p className="mt-2">
                    {integration.lastSyncAt
                      ? `Last sync ${new Date(integration.lastSyncAt).toLocaleString()}`
                      : "No sync yet"}
                  </p>
                </div>
              </div>
              {integration.source === "sdk_events" && integration.status === "not_configured" ? (
                <p className="mt-4 text-sm text-slate-400">
                  Install the SDK with your API key from the API keys page to start ingesting events.
                </p>
              ) : null}
              {integration.source === "stripe" && integration.status !== "connected" ? (
                <p className="mt-4 text-sm text-slate-400">
                  Run <code className="text-cyan-200">datajam sync</code> with Stripe configured in your SDK project.
                </p>
              ) : null}
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

function Stat({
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

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "connected"
      ? "bg-emerald-300/10 text-emerald-200"
      : status === "error"
        ? "bg-red-300/10 text-red-200"
        : "bg-white/10 text-slate-300";
  return <span className={`rounded-full px-2 py-1 text-xs capitalize ${styles}`}>{status.replaceAll("_", " ")}</span>;
}
