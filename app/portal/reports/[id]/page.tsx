import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../../lib/auth";
import { getSavedReport } from "../../../../lib/reports";

export default async function SavedReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const { id } = await params;
  const report = await getSavedReport(user.id, id);
  if (!report) {
    redirect("/portal/reports");
  }

  const { definition } = report;

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <Link href="/portal/reports" className="text-sm text-cyan-200 hover:text-cyan-100">
          ← Back to reports
        </Link>

        <header className="mt-6 border-b border-white/10 pb-8">
          <p className="text-sm font-semibold text-cyan-200">Saved snapshot</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">{report.name}</h1>
          <p className="mt-2 text-slate-400">Captured {new Date(report.createdAt).toLocaleString()}</p>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Events" value={definition.funnel.events} />
          <Stat label="Customers" value={definition.funnel.customers} />
          <Stat label="Identified" value={definition.funnel.identified} />
          <Stat label="Insights" value={definition.funnel.insights} />
          <Stat label="Actions" value={definition.funnel.actions} />
          <Stat label="Resolved" value={definition.funnel.resolvedActions} />
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card title="Top events">
            {definition.topEvents.map((row) => (
              <Row key={row.eventName} left={row.eventName} right={String(row.count)} />
            ))}
          </Card>
          <Card title="Top sources">
            {definition.topSources.map((row) => (
              <Row key={row.source} left={row.source} right={String(row.count)} />
            ))}
          </Card>
        </section>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-4 space-y-2">{children}</div>
    </div>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <span className="capitalize">{left}</span>
      <span className="font-semibold">{right}</span>
    </div>
  );
}
