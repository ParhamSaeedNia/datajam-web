import Link from "next/link";

const links = [
  { href: "/portal/command-center", label: "Command Center" },
  { href: "/portal/insights", label: "Insights" },
  { href: "/portal/actions", label: "Actions" },
  { href: "/portal/automations", label: "Automations" },
  { href: "/portal/reports", label: "Reports" },
  { href: "/portal/journey", label: "Journey" },
  { href: "/portal/customers", label: "Customers" },
  { href: "/portal/segments", label: "Segments" },
  { href: "/portal/data-health", label: "Data Health" },
  { href: "/portal/integrations", label: "Integrations" },
  { href: "/portal/settings", label: "Settings" },
  { href: "/portal/notifications", label: "Alerts" },
  { href: "/portal/playbooks", label: "Playbooks" },
  { href: "/portal", label: "API keys" },
];

export function PortalNav({ active }: { active: string }) {
  return (
    <nav className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={
            active === link.href
              ? "rounded-full bg-white/10 px-3 py-1.5 text-white"
              : "rounded-full px-3 py-1.5 hover:bg-white/10 hover:text-white"
          }
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
