import Link from "next/link";
import { cookies } from "next/headers";
import { PortalNav } from "./_components/portal-nav";
import { ensureDefaultApiKey, listApiKeys } from "../../lib/api-key";
import { getCurrentUser } from "../../lib/auth";

export default async function PortalPage() {
  const user = await getCurrentUser();
  const cookieStore = await cookies();
  let newKey = cookieStore.get("datajam_new_key")?.value ?? null;
  let keys: Awaited<ReturnType<typeof listApiKeys>> = [];

  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#050816] px-6 text-white">
        <section className="w-full max-w-xl rounded-[2rem] border border-white/10 bg-white/[0.05] p-8 text-center shadow-2xl">
          <Link href="/" className="text-sm font-semibold text-cyan-200">
            DataJam
          </Link>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight">Create your cloud API key</h1>
          <p className="mt-4 leading-7 text-slate-300">
            Sign in with Google to create API keys for hosted DataJam storage. Your SDK can
            still run locally without an account.
          </p>
          <a
            href="/api/auth/google"
            className="mt-8 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-200"
          >
            Continue with Google
          </a>
        </section>
      </main>
    );
  }

  keys = await listApiKeys(user.id);
  if (keys.filter((key) => !key.revoked_at).length === 0) {
    const created = await ensureDefaultApiKey(user.id);
    if (created) {
      newKey = created.key;
      keys = await listApiKeys(user.id);
    }
  }

  return (
    <main className="min-h-screen bg-[#050816] px-6 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-4 border-b border-white/10 pb-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Link href="/" className="text-sm font-semibold text-cyan-200">
              DataJam Cloud
            </Link>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">API keys</h1>
            <p className="mt-2 text-slate-300">Signed in as {user.email}</p>
          </div>
          <div className="flex flex-col gap-4 md:items-end">
            <PortalNav active="/portal" />
            <form action="/api/auth/logout" method="post">
              <button className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium hover:bg-white/10">
                Sign out
              </button>
            </form>
          </div>
        </header>

        {newKey ? (
          <section className="mt-8 rounded-3xl border border-emerald-300/20 bg-emerald-300/10 p-6">
            <p className="text-sm font-semibold text-emerald-200">Your API key is ready</p>
            <p className="mt-2 text-sm text-slate-300">
              Copy this now. It will not be shown again after you leave this page.
            </p>
            <pre className="mt-4 overflow-x-auto rounded-2xl bg-[#07110d] p-4 text-sm text-emerald-100">
              <code>{newKey}</code>
            </pre>
            <p className="mt-4 text-sm text-slate-400">Add it to your project&apos;s environment:</p>
            <pre className="mt-2 overflow-x-auto rounded-2xl bg-[#07110d] p-4 text-sm text-emerald-100">
              <code>{`DATAJAM_API_KEY=${newKey}`}</code>
            </pre>
          </section>
        ) : null}

        <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-2xl font-semibold">Create a key</h2>
            <form action="/api/api-keys" method="post" className="mt-5 flex flex-col gap-3 sm:flex-row">
              <input
                name="name"
                placeholder="Production app"
                className="min-h-12 flex-1 rounded-full border border-white/10 bg-white/10 px-4 text-white outline-none placeholder:text-slate-400"
              />
              <button className="rounded-full bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-200">
                Generate key
              </button>
            </form>

            <div className="mt-8 space-y-3">
              {keys.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-slate-300">
                  No API keys yet.
                </p>
              ) : (
                keys.map((key) => (
                  <div
                    key={key.id}
                    className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold">{key.name}</p>
                      <p className="mt-1 text-sm text-slate-400">
                        {key.key_prefix}... · {key.revoked_at ? "Revoked" : "Active"}
                      </p>
                    </div>
                    {!key.revoked_at ? (
                      <form action="/api/api-keys/revoke" method="post">
                        <input type="hidden" name="id" value={key.id} />
                        <button className="rounded-full border border-red-300/20 px-4 py-2 text-sm text-red-200 hover:bg-red-300/10">
                          Revoke
                        </button>
                      </form>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>

          <aside className="rounded-3xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-2xl font-semibold">SDK setup</h2>
            <p className="mt-3 leading-7 text-slate-300">
              Use this when you want DataJam to store data in the hosted Postgres database
              instead of local SQLite.
            </p>
            <pre className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-[#070b15] p-4 text-sm leading-7 text-emerald-100">
              <code>{`import { DataJam } from "datajam";

const datajam = new DataJam({
  apiKey: process.env.DATAJAM_API_KEY,
  cloudUrl: "${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}"
});`}</code>
            </pre>
          </aside>
        </section>
      </div>
    </main>
  );
}
