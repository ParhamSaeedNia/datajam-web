import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../../lib/auth";
import { getCustomer } from "../../../../lib/customers";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const { id } = await params;
  const customer = await getCustomer(user.id, id);
  if (!customer) {
    redirect("/portal/customers");
  }

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <Link href="/portal/customers" className="text-sm text-cyan-200 hover:text-cyan-100">
          ← Back to customers
        </Link>

        <header className="mt-6 border-b border-white/10 pb-8">
          <p className="text-sm font-semibold text-cyan-200">Customer 360</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">
            {customer.name ?? customer.displayId}
          </h1>
          <p className="mt-2 text-slate-300">
            {customer.externalId ? `External ID: ${customer.externalId}` : "Anonymous visitor"}
            {customer.email ? ` · ${customer.email}` : ""}
          </p>
        </header>

        <section className="mt-8 grid gap-4 md:grid-cols-4">
          <Metric label="Events" value={String(customer.eventCount)} />
          <Metric label="Sessions" value={String(customer.sessionCount)} />
          <Metric
            label="Current state"
            value={customer.state?.currentState ?? "new"}
          />
          <Metric label="Risk" value={customer.state?.riskLevel ?? "none"} />
        </section>

        {customer.state ? (
          <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">State & risk</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <div>
                <p className="text-sm text-slate-400">Journey stage</p>
                <p className="mt-1 font-medium capitalize">{customer.state.journeyStage}</p>
              </div>
              <div>
                <p className="text-sm text-slate-400">Previous state</p>
                <p className="mt-1 font-medium capitalize">{customer.state.previousState ?? "—"}</p>
              </div>
              <div>
                <p className="text-sm text-slate-400">State entered</p>
                <p className="mt-1 font-medium">
                  {new Date(customer.state.stateEnteredAt).toLocaleString()}
                </p>
              </div>
            </div>
            {customer.state.riskReasons.length > 0 ? (
              <div className="mt-4">
                <p className="text-sm text-slate-400">Risk reasons</p>
                <ul className="mt-2 space-y-1 text-sm text-amber-100">
                  {customer.state.riskReasons.map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Event timeline</h2>
            <div className="mt-5 space-y-3">
              {customer.events.length === 0 ? (
                <p className="text-slate-400">No events recorded yet.</p>
              ) : (
                customer.events.map((event, index) => (
                  <div
                    key={`${event.occurredAt}-${index}`}
                    className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <p className="font-medium">{event.eventName}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(event.occurredAt).toLocaleString()}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-slate-400">
                      {event.eventType} · {event.path}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <aside className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Profile traits</h2>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#070b15] p-4 text-sm text-emerald-100">
              <code>{JSON.stringify(customer.traits, null, 2)}</code>
            </pre>
            <p className="mt-4 text-sm text-slate-400">
              Last event: {customer.lastEventName ?? "—"} on {customer.lastPath ?? "—"}
            </p>
          </aside>
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
