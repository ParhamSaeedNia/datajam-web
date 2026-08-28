import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { installPlaybook, listPlaybooks } from "../../../lib/playbooks";

export default async function PlaybooksPage({
  searchParams,
}: {
  searchParams: Promise<{ installed?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const playbooks = await listPlaybooks(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Act & Learn</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Playbooks</h1>
              <p className="mt-2 text-slate-300">
                Reusable workflows for insight triage, risk outreach, and overdue reminders.
              </p>
            </div>
            <PortalNav active="/portal/playbooks" />
          </div>
        </header>

        {params.installed ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Playbook installed as an automation.
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2">
          {playbooks.map((playbook) => (
            <div
              key={playbook.id}
              className="rounded-3xl border border-white/10 bg-white/[0.04] p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex gap-2 text-xs">
                    {playbook.isSystem ? (
                      <span className="rounded-full bg-cyan-300/10 px-2 py-1 text-cyan-200">System</span>
                    ) : null}
                    <span className="rounded-full bg-white/10 px-2 py-1 capitalize text-slate-300">
                      {playbook.triggerType.replaceAll("_", " ")}
                    </span>
                  </div>
                  <h2 className="mt-3 text-xl font-semibold">{playbook.name}</h2>
                  <p className="mt-2 text-slate-400">{playbook.description}</p>
                </div>
              </div>
              {playbook.installed ? (
                <p className="mt-5 text-sm text-emerald-200">Installed</p>
              ) : (
                <form action={installPlaybookAction} className="mt-5">
                  <input type="hidden" name="workspaceId" value={user.id} />
                  <input type="hidden" name="playbookId" value={playbook.id} />
                  <button className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-slate-950">
                    Install playbook
                  </button>
                </form>
              )}
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

async function installPlaybookAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const playbookId = String(formData.get("playbookId") ?? "");
  await installPlaybook({ workspaceId, playbookId });
  redirect("/portal/playbooks?installed=1");
}
