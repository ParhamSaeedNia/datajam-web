import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#050816] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,#2dd4bf33,transparent_34%),radial-gradient(circle_at_70%_20%,#8b5cf633,transparent_30%),linear-gradient(180deg,#050816_0%,#0b1022_55%,#050816_100%)]" />

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <a href="#" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white text-lg font-black text-[#050816]">
            D
          </span>
          <span className="text-xl font-semibold tracking-tight">DataJam</span>
        </a>
        <nav className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
          <a href="#features" className="hover:text-white">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-white">
            How it works
          </a>
          <a href="#code" className="hover:text-white">
            Code
          </a>
          <Link href="/docs" className="hover:text-white">
            Docs
          </Link>
          <Link href="/portal" className="hover:text-white">
            Portal
          </Link>
        </nav>
        <Link
          href="/portal"
          className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white shadow-sm backdrop-blur transition hover:border-white/30 hover:bg-white/10"
        >
          Get API key
        </Link>
      </header>

      <section className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1.08fr_0.92fr] lg:pb-28 lg:pt-24">
        <div>
          <div className="mb-6 inline-flex rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200">
            Local-first analytics. No SaaS account required.
          </div>
          <h1 className="max-w-4xl text-5xl font-semibold leading-[1.02] tracking-[-0.05em] text-white md:text-7xl">
            Stripe revenue and product analytics in one local SDK.
          </h1>
          <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-300 md:text-xl">
            DataJam helps developers sync Stripe data, track page views and button clicks,
            store everything in SQLite, and open a lightweight dashboard from their own
            Node.js app.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/portal"
              className="rounded-full bg-white px-6 py-3 text-center text-sm font-semibold text-[#050816] transition hover:bg-slate-200"
            >
              Get an API key
            </Link>
            <a
              href="https://www.npmjs.com/package/datajam"
              className="rounded-full border border-white/15 px-6 py-3 text-center text-sm font-semibold text-white transition hover:bg-white/10"
            >
              npm install datajam
            </a>
          </div>
          <div className="mt-8 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-8">
            <Stat value="SQLite" label="local storage" />
            <Stat value="Stripe" label="revenue sync" />
            <Stat value="Web" label="event tracking" />
          </div>
        </div>

        <div className="rounded-[2rem] border border-white/10 bg-white/[0.06] p-3 shadow-2xl shadow-cyan-950/30 backdrop-blur">
          <div className="rounded-[1.5rem] border border-white/10 bg-[#08111f] p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-400">DataJam Dashboard</p>
                <h2 className="text-xl font-semibold">Revenue + product signals</h2>
              </div>
              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                Local
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Metric title="Revenue" value="$12.8k" />
              <Metric title="MRR" value="$4.2k" />
              <Metric title="Page views" value="18.4k" />
              <Metric title="Top CTA" value="checkout" />
            </div>
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <div className="mb-4 flex items-end justify-between">
                <div>
                  <p className="text-sm text-slate-400">Traffic by source</p>
                  <p className="text-2xl font-semibold">google / x / direct</p>
                </div>
              </div>
              <div className="flex h-36 items-end gap-3">
                {[42, 72, 50, 88, 65, 94, 78, 105].map((height, index) => (
                  <div
                    key={index}
                    className="flex-1 rounded-t-xl bg-gradient-to-t from-cyan-400 to-emerald-300"
                    style={{ height }}
                  />
                ))}
              </div>
            </div>
            <div className="mt-5 space-y-3">
              {["/pricing", "/docs", "/"].map((page, index) => (
                <div
                  key={page}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3"
                >
                  <span className="text-sm text-slate-300">{page}</span>
                  <span className="text-sm font-semibold">{[8420, 5100, 3200][index]} views</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="relative z-10 mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-200">What it does</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">
            One package for the numbers developers actually need.
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Feature
            title="Sync Stripe locally"
            description="Fetch customers, subscriptions, invoices, charges, refunds, and products into a local SQLite database."
          />
          <Feature
            title="Track product behavior"
            description="Collect page views, sessions, referrers, custom events, and marked button clicks with datajam/browser."
          />
          <Feature
            title="Open a local dashboard"
            description="Serve a lightweight dashboard for revenue, MRR, top pages, top referrers, and conversion-oriented events."
          />
        </div>
      </section>

      <section id="how-it-works" className="relative z-10 mx-auto max-w-7xl px-6 py-20">
        <div className="rounded-[2rem] border border-white/10 bg-white/[0.05] p-8 md:p-10">
          <h2 className="text-3xl font-semibold tracking-tight md:text-5xl">How DataJam works</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-4">
            <Step number="01" title="Install" text="Add datajam to your backend Node.js project." />
            <Step number="02" title="Sync" text="Pull Stripe business data into .datajam/datajam.db." />
            <Step number="03" title="Track" text="Use datajam/browser to collect first-party product events." />
            <Step number="04" title="Analyze" text="Open the dashboard and inspect revenue plus behavior together." />
          </div>
        </div>
      </section>

      <section id="code" className="relative z-10 mx-auto grid max-w-7xl gap-5 px-6 py-20 lg:grid-cols-2">
        <CodeBlock
          title="Backend"
          code={`import { DataJam } from "datajam";

const datajam = new DataJam({
  stripeSecretKey: process.env.STRIPE_SECRET_KEY
});

app.use("/datajam", datajam.middleware());

await datajam.sync();
await datajam.dashboard();`}
        />
        <CodeBlock
          title="Frontend"
          code={`import { initDataJam, track } from "datajam/browser";

initDataJam({
  endpoint: "/datajam/events"
});

track("signup_started", {
  plan: "premium"
});`}
        />
      </section>

      <section className="relative z-10 mx-auto max-w-5xl px-6 py-24 text-center">
        <h2 className="text-4xl font-semibold tracking-tight md:text-6xl">
          Build your own analytics stack without sending data away.
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-slate-300">
          DataJam is designed for developers who want local ownership, simple setup, and a path
          from product behavior to revenue attribution.
        </p>
        <Link
          href="/docs"
          className="mt-9 inline-flex rounded-full bg-cyan-300 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200"
        >
          Read the documentation
        </Link>
      </section>
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-sm text-slate-400">{label}</p>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Feature({ title, description }: { title: string; description: string }) {
  return (
    <article className="rounded-[1.5rem] border border-white/10 bg-white/[0.05] p-6">
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="mt-3 leading-7 text-slate-300">{description}</p>
    </article>
  );
}

function Step({ number, title, text }: { number: string; title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-[#050816]/60 p-5">
      <p className="text-sm font-semibold text-cyan-200">{number}</p>
      <h3 className="mt-4 text-xl font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">{text}</p>
    </div>
  );
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#070b15]">
      <div className="border-b border-white/10 px-5 py-3 text-sm font-semibold text-slate-300">
        {title}
      </div>
      <pre className="overflow-x-auto p-5 text-sm leading-7 text-emerald-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}
