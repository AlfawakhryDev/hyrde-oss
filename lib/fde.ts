// ── Forward deployed engineers: the business rules ───────────────────
// Pure functions only, so every number a client or engineer sees is testable.

/** Engineers are tagged by the systems they integrate, not by job title. */
export const INTEGRATION_SKILLS = [
  "QuickBooks", "Procore", "AppFolio", "Yardi", "Buildium", "Autodesk Construction Cloud",
  "Sage Intacct", "Stripe", "Plaid", "DocuSign", "Salesforce", "HubSpot",
  "Receipt OCR", "Document AI", "ETL and data pipelines", "Mobile apps", "Web apps",
] as const;

export interface PricingSettings {
  discovery_sprint_cents: number;
  continuous_monthly_cents: number;
  margin_bps: number;
}
export interface CompanyPricing {
  discovery_sprint_cents: number | null;
  continuous_monthly_cents: number | null;
  margin_bps: number | null;
}

/** A client's own price wins; null falls back to the default. 0 is a real price (design partner). */
export function effectivePricing(settings: PricingSettings, company: CompanyPricing): PricingSettings {
  return {
    discovery_sprint_cents: company.discovery_sprint_cents ?? settings.discovery_sprint_cents,
    continuous_monthly_cents: company.continuous_monthly_cents ?? settings.continuous_monthly_cents,
    margin_bps: company.margin_bps ?? settings.margin_bps,
  };
}

/** The one price the client sees: payout plus margin, rounded to whole dollars. */
export function clientPriceCents(payoutCents: number, marginBps: number): number {
  return Math.round((payoutCents * (10_000 + marginBps)) / 10_000 / 100) * 100;
}

export function money(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** "1,200" or "$1,200" from a form field, to cents. Empty stays null: unknown is not zero. */
export function parseDollarsToCents(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").replace(/[$,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export interface EngineerForMatch { user_id: string; skills: string[]; status: string }

/** Approved engineers only, most overlapping integration skills first. */
export function rankEngineers<E extends EngineerForMatch>(engineers: E[], integrations: string[]): (E & { overlap: number })[] {
  const want = new Set(integrations.map(s => s.toLowerCase()));
  return engineers
    .filter(e => e.status === "approved")
    .map(e => ({ ...e, overlap: e.skills.filter(s => want.has(s.toLowerCase())).length }))
    .sort((a, b) => b.overlap - a.overlap);
}

export interface ExportTicket {
  title: string;
  problem: string | null;
  acceptance_criteria: string | null;
  integrations: string[];
  status: string;
}

export function ticketsToMarkdown(company: string, tickets: ExportTicket[]): string {
  const parts = tickets.map(t => [
    `## ${t.title}`,
    `Status: ${t.status}${t.integrations.length ? ` · Integrations: ${t.integrations.join(", ")}` : ""}`,
    "", "### Problem", t.problem || "—",
    "", "### Acceptance criteria", t.acceptance_criteria || "—",
  ].join("\n"));
  return `# ${company}: tickets\n\n${parts.join("\n\n")}\n`;
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Columns Linear and Jira CSV importers both map: Title, Description, Labels. */
export function ticketsToCsv(tickets: ExportTicket[]): string {
  const rows = tickets.map(t => [
    t.title,
    `${t.problem ?? ""}\n\nAcceptance criteria:\n${t.acceptance_criteria ?? ""}`.trim(),
    t.integrations.join(","),
    t.status,
  ].map(csvCell).join(","));
  return ["Title,Description,Labels,Status", ...rows].join("\n") + "\n";
}
