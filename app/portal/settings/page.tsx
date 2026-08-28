import { redirect } from "next/navigation";
import { PortalNav } from "../_components/portal-nav";
import { getCurrentUser } from "../../../lib/auth";
import { getWorkspaceSettings, updateWorkspaceSettings } from "../../../lib/settings";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/portal");
  }

  const params = await searchParams;
  const settings = await getWorkspaceSettings(user.id);

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 border-b border-white/10 pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-cyan-200">Manage</p>
              <h1 className="mt-2 text-4xl font-semibold tracking-tight">Settings</h1>
              <p className="mt-2 text-slate-300">
                Workspace governance, retention, and notification preferences.
              </p>
            </div>
            <PortalNav active="/portal/settings" />
          </div>
        </header>

        {params.saved ? (
          <div className="mb-6 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            Settings saved.
          </div>
        ) : null}

        <form action={saveSettingsAction} className="space-y-6 rounded-3xl border border-white/10 bg-white/[0.04] p-6">
          <input type="hidden" name="workspaceId" value={user.id} />

          <Field label="Workspace display name">
            <input
              name="displayName"
              defaultValue={settings.displayName ?? ""}
              placeholder="My product workspace"
              className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
            />
          </Field>

          <Field label="Timezone">
            <select
              name="timezone"
              defaultValue={settings.timezone}
              className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
            >
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Tehran">Asia/Tehran</option>
            </select>
          </Field>

          <Field label="Data retention (days)">
            <input
              name="retentionDays"
              type="number"
              min={30}
              max={730}
              defaultValue={settings.retentionDays}
              className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
            />
          </Field>

          <Field label="Notification email">
            <input
              name="notifyEmail"
              type="email"
              defaultValue={settings.notifyEmail ?? user.email}
              className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3 outline-none"
            />
          </Field>

          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              name="maskPii"
              defaultChecked={settings.maskPii}
              className="h-4 w-4 rounded border-white/20"
            />
            Mask PII in portal views (email and names)
          </label>

          <button className="rounded-full bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950">
            Save settings
          </button>
        </form>

        <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-sm text-slate-400">
          <h2 className="text-lg font-semibold text-white">Governance notes</h2>
          <ul className="mt-4 space-y-2">
            <li>Workspace ID: {user.id}</li>
            <li>Retention policy is stored for future purge jobs.</li>
            <li>PII masking will apply to customer list and detail views in a future update.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-slate-400">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

async function saveSettingsAction(formData: FormData) {
  "use server";
  const workspaceId = String(formData.get("workspaceId") ?? "");
  await updateWorkspaceSettings({
    workspaceId,
    displayName: String(formData.get("displayName") ?? "") || undefined,
    timezone: String(formData.get("timezone") ?? "") || undefined,
    retentionDays: Number(formData.get("retentionDays") ?? 365),
    notifyEmail: String(formData.get("notifyEmail") ?? "") || undefined,
    maskPii: formData.get("maskPii") === "on",
  });
  redirect("/portal/settings?saved=1");
}
