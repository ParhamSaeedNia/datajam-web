import Link from "next/link";

const sections = [
  {
    title: "Install",
    body: "Install DataJam in your backend or full-stack Node.js project. The server entrypoint uses Stripe, filesystem access, and either SQLite (local) or DataJam Cloud (hosted).",
    code: "npm install datajam",
  },
  {
    title: "Backend setup",
    body: "Create one DataJam instance on the server. Keep Stripe secret keys server-side only.",
    code: `import { DataJam } from "datajam";

const datajam = new DataJam({
  stripeSecretKey: process.env.STRIPE_SECRET_KEY
});

await datajam.init();
await datajam.sync({ full: true });`,
  },
  {
    title: "Cloud mode",
    body: "Pass a DataJam API key to send sync data and tracked events to this app's Postgres database. The hosted portal replaces the local dashboard.",
    code: `const datajam = new DataJam({
  stripeSecretKey: process.env.STRIPE_SECRET_KEY,
  apiKey: process.env.DATAJAM_API_KEY,
  cloudUrl: process.env.DATAJAM_CLOUD_URL ?? "http://localhost:3000"
});

await datajam.sync({ full: true });
const { url } = await datajam.dashboard();
// url -> http://localhost:3000/portal`,
  },
  {
    title: "Next.js setup",
    body: "Run DataJam Cloud on port 3000 and your Next.js app on another port. Proxy events through API routes so the API key stays on the server.",
    code: `// app/api/datajam/events/route.ts
import { datajam } from "@/lib/datajam";

export async function POST(request: Request) {
  const body = await request.json();
  const events = Array.isArray(body.events) ? body.events : [body];
  await datajam.track(events);
  return Response.json({ ok: true }, { status: 202 });
}

// components/DataJamTracker.tsx
"use client";
import { initDataJam } from "datajam/browser";

initDataJam({
  endpoint: "/api/datajam/events",
  identifyEndpoint: "/api/datajam/identify"
});`,
  },
  {
    title: "Identify users",
    body: "Call identify() after login to merge anonymous visitors into known customers in the portal.",
    code: `import { identify } from "datajam/browser";

identify(user.id, {
  email: user.email,
  name: user.name,
  plan: "pro"
});`,
  },
  {
    title: "Event ingestion",
    body: "Mount the middleware in Express-style backends, or use Next.js API routes that call datajam.track().",
    code: `app.use("/datajam", datajam.middleware());

// accepts:
// POST /datajam/events
// POST /datajam/track
// POST /datajam`,
  },
  {
    title: "Browser tracking",
    body: "Use the browser-only export in frontend code. This does not include Stripe, SQLite, or Node-only modules.",
    code: `import { initDataJam, track } from "datajam/browser";

initDataJam({
  endpoint: "/api/datajam/events"
});

track("signup_started", {
  plan: "premium"
});`,
  },
  {
    title: "Marked clicks",
    body: "DataJam tracks marked clicks by default instead of every click on the page. This keeps analytics cleaner and avoids collecting noisy data.",
    code: `<button data-dj-click="checkout_cta">
  Start trial
</button>`,
  },
  {
    title: "Portal",
    body: "After events flow in, use the hosted portal for Command Center, Customers, Insights, Actions, Automations, Journey, Reports, and Data Health.",
    code: `/portal/command-center
/portal/customers
/portal/insights
/portal/actions
/portal/reports
/portal/data-health`,
  },
  {
    title: "Dashboard",
    body: "Local mode starts a dashboard on port 3210. Cloud mode opens this hosted portal instead.",
    code: `const dashboard = await datajam.dashboard();
console.log(dashboard.url);
// local:  http://127.0.0.1:3210
// cloud:  https://your-host/portal`,
  },
];

export default function DocsPage() {
  return (
    <main className="min-h-screen bg-[#050816] text-white">
      <header className="border-b border-white/10 bg-[#050816]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
          <Link href="/" className="text-xl font-semibold">
            DataJam
          </Link>
          <Link
            href="/portal"
            className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
          >
            Get API key
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-200">
            Documentation
          </p>
          <h1 className="mt-4 text-5xl font-semibold tracking-[-0.04em] md:text-7xl">
            Add local-first analytics to your app.
          </h1>
          <p className="mt-6 text-lg leading-8 text-slate-300">
            DataJam has two entrypoints: a backend SDK for Stripe sync, storage, and ingestion;
            and a browser tracker for page views, identity, and product events. Use local SQLite
            or connect to DataJam Cloud for the hosted CX portal.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-6 pb-20 lg:grid-cols-[260px_1fr]">
        <aside className="h-fit rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:sticky lg:top-6">
          <p className="mb-4 text-sm font-semibold text-slate-300">On this page</p>
          <nav className="space-y-2">
            {sections.map((section) => (
              <a
                key={section.title}
                href={`#${slug(section.title)}`}
                className="block rounded-2xl px-3 py-2 text-sm text-slate-400 hover:bg-white/10 hover:text-white"
              >
                {section.title}
              </a>
            ))}
          </nav>
        </aside>

        <div className="space-y-6">
          {sections.map((section) => (
            <article
              id={slug(section.title)}
              key={section.title}
              className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-6 md:p-8"
            >
              <h2 className="text-2xl font-semibold">{section.title}</h2>
              <p className="mt-3 max-w-3xl leading-7 text-slate-300">{section.body}</p>
              <pre className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-[#070b15] p-5 text-sm leading-7 text-emerald-100">
                <code>{section.code}</code>
              </pre>
            </article>
          ))}

          <article className="rounded-[1.5rem] border border-cyan-300/20 bg-cyan-300/10 p-6 md:p-8">
            <h2 className="text-2xl font-semibold">What DataJam stores</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <InfoCard
                title="Stripe data"
                items={[
                  "customers",
                  "products and prices",
                  "subscriptions",
                  "invoices and charges",
                  "refunds and payment intents",
                ]}
              />
              <InfoCard
                title="Web analytics"
                items={[
                  "visitors and sessions",
                  "page views",
                  "custom events",
                  "marked button clicks",
                  "referrers and UTM campaigns",
                ]}
              />
            </div>
          </article>

          <article className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-6 md:p-8">
            <h2 className="text-2xl font-semibold">CLI commands</h2>
            <pre className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-[#070b15] p-5 text-sm leading-7 text-emerald-100">
              <code>{`npx datajam init
npx datajam sync --full
npx datajam dashboard
npx datajam doctor`}</code>
            </pre>
          </article>

          <article className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-6 md:p-8">
            <h2 className="text-2xl font-semibold">Security notes</h2>
            <ul className="mt-4 space-y-3 leading-7 text-slate-300">
              <li>Install the main `datajam` SDK only in server-side code.</li>
              <li>Never expose Stripe secret keys to the browser.</li>
              <li>Do not commit `.datajam/`, `.env`, or `.env.local`.</li>
              <li>The dashboard has no authentication and is intended for local/internal use.</li>
            </ul>
          </article>
        </div>
      </section>
    </main>
  );
}

function InfoCard({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#050816]/60 p-5">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-slate-300">
        {items.map((item) => (
          <li key={item}>- {item}</li>
        ))}
      </ul>
    </div>
  );
}

function slug(value: string) {
  return value.toLowerCase().replaceAll(" ", "-");
}
