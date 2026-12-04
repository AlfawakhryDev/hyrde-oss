"use client";
import Link from "next/link";
import Logo from "./Logo";
import { useT } from "./I18nProvider";

const COLUMNS: { heading: string; links: { href: string; label: string }[] }[] = [
  {
    heading: "Product",
    links: [
      { href: "/#how", label: "How it works" },
      { href: "/#pricing", label: "Pricing" },
      { href: "/portal", label: "Client portal" },
    ],
  },
  {
    heading: "Engineers",
    links: [
      { href: "/engineers/apply", label: "Apply" },
    ],
  },
];

const HEADING_KEY: Record<string, string> = {
  Product: "footer.product",
};

export default function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-border-crisp bg-surface-gray">
      <div className="mx-auto max-w-[1120px] px-5 md:px-6 py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 text-[13px] leading-relaxed text-on-surface-variant max-w-[240px]">
              {t("footer.tagline")}
            </p>
            <a
              href="mailto:abdelrahman@hyrde.net"
              className="mt-4 inline-block text-[13px] text-on-surface-variant hover:text-on-surface transition-colors"
            >
              abdelrahman@hyrde.net
            </a>
          </div>

          {COLUMNS.map(col => (
            <nav key={col.heading} aria-label={col.heading}>
              <h3 className="text-[13px] font-medium text-on-surface mb-3">{t(HEADING_KEY[col.heading] ?? col.heading)}</h3>
              <ul className="space-y-2">
                {col.links.map(l => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="text-[13px] text-on-surface-variant hover:text-on-surface transition-colors"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 pt-6 border-t border-border-crisp flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-on-surface-variant">© 2026 Hyrde</p>
          <div className="flex items-center gap-4">
            <p className="text-[13px] text-on-surface-variant">{t("footer.madeIn")}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
