import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { listCustomers } from "../../../lib/customers";

export default async function CustomersPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const customers = await listCustomers(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Understand</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Customers</h1>
              <p className="mt-2 text-slate-300">
                Profiles with state, risk, and event history from your product data.
              </p>
            </div>
            <PortalNav active="/portal/customers" />
          </div>
        </header>

        <div className="overflow-x-auto rounded-3xl border border-white/10 bg-white/[0.04]">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-white/[0.03] text-slate-400">
              <tr>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">State</th>
                <th className="px-5 py-4 font-medium">Risk</th>
                <th className="px-5 py-4 font-medium">Last seen</th>
                <th className="px-5 py-4 font-medium">Events</th>
              </tr>
            </thead>
            <tbody>
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                    No customers yet. Send events from your app with the DataJam SDK.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.id} className="border-b border-white/5 last:border-0">
                    <td className="px-5 py-4">
                      <Link href={`/portal/customers/${customer.id}`} className="font-semibold hover:text-cyan-200">
                        {customer.name ?? customer.displayId}
                      </Link>
                      <p className="mt-1 text-xs text-slate-400">
                        {customer.externalId ? `ID: ${customer.externalId}` : "Anonymous"}
                      </p>
                    </td>
                    <td className="px-5 py-4 capitalize text-slate-300">
                      {customer.currentState.replaceAll("_", " ")}
                    </td>
                    <td className="px-5 py-4">
                      <RiskBadge level={customer.riskLevel} />
                    </td>
                    <td className="px-5 py-4 text-slate-300">
                      {customer.lastSeenAt ? new Date(customer.lastSeenAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-5 py-4">{customer.eventCount}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

function RiskBadge({ level }: { level: string }) {
  const styles =
    level === "high"
      ? "bg-red-300/10 text-red-200"
      : level === "medium"
        ? "bg-amber-300/10 text-amber-200"
        : level === "low"
          ? "bg-cyan-300/10 text-cyan-200"
          : "bg-white/10 text-slate-300";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${styles}`}>{level}</span>;
}
