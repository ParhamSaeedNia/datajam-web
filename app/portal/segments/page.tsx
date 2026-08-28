import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { createSegment, listSegments } from "../../../lib/segments";

export default async function SegmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const segments = await listSegments(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Understand</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Segments</h1>
              <p className="mt-2 text-slate-300">
                Reusable cohorts built from customer state, behavior, and traits.
              </p>
            </div>
            <PortalNav active="/portal/segments" />
          </div>
        </header>

        {params.created ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Segment created successfully.
          </div>
        ) : null}

        <section className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Your segments</h2>
            <div className="mt-5 space-y-3">
              {segments.map((segment) => (
                <div
                  key={segment.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold">{segment.name}</p>
                      <p className="mt-1 text-sm text-slate-400">
                        {segment.description ?? "No description"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold">{segment.memberCount}</p>
                      <p className="text-xs text-slate-500">members</p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2 text-xs">
                    {segment.isSuggested ? (
                      <span className="rounded-full bg-cyan-300/10 px-2 py-1 text-cyan-200">Suggested</span>
                    ) : null}
                    <span className="rounded-full bg-white/10 px-2 py-1 text-slate-300">
                      {segment.segmentType}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-semibold">Create segment</h2>
            <form action={createSegmentAction} className="mt-5 space-y-4">
              <input type="hidden" name="workspaceId" value={user.id} />
              <input
                name="name"
                required
                placeholder="Segment name"
                className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              />
              <select
                name="preset"
                className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
              >
                <option value="high_risk">High-risk customers</option>
                <option value="identified">Identified users</option>
                <option value="dormant">Dormant customers</option>
                <option value="active">Active in last 7 days</option>
              </select>
              <button className="w-full rounded-full bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950">
                Create segment
              </button>
            </form>
          </aside>
        </section>
      </div>
    </main>
  );
}

async function createSegmentAction(formData: FormData) {
  "use server";

  const workspaceId = String(formData.get("workspaceId") ?? "");
  const name = String(formData.get("name") ?? "");
  const preset = String(formData.get("preset") ?? "high_risk");

  const definitions = {
    high_risk: {
      logic: "and" as const,
      conditions: [{ field: "risk_level", operator: "eq" as const, value: "high" }],
    },
    identified: {
      logic: "and" as const,
      conditions: [{ field: "has_external_id", operator: "eq" as const, value: true }],
    },
    dormant: {
      logic: "and" as const,
      conditions: [{ field: "journey_stage", operator: "eq" as const, value: "dormant" }],
    },
    active: {
      logic: "and" as const,
      conditions: [{ field: "days_since_last_seen", operator: "lte" as const, value: 7 }],
    },
  };

  const definition = definitions[preset as keyof typeof definitions] ?? definitions.high_risk;
  await createSegment({ workspaceId, name, definition });
  redirect("/portal/segments?created=1");
}
