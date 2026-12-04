import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { money } from "@/lib/fde";
import { Card, Field, Page, Section, button, ghost, input } from "@/components/fde/ui";
import { createClientFromLead, createCompany, dismissLead, updatePricingSettings } from "./actions";

export const metadata: Metadata = { title: "Clients", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/clients");
  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (!isAdmin) redirect("/dashboard");

  const [{ data: settings }, { data: companies }, { data: leads }] = await Promise.all([
    supabase.from("pricing_settings").select("*").single(),
    supabase.from("client_companies").select("id, name, website, discovery_sprint_cents, created_at").order("created_at", { ascending: false }),
    supabase.from("leads").select("id, created_at, contact_name, email, company, outcome, source").eq("status", "new").order("created_at", { ascending: false }).limit(50),
  ]);

  return (
    <Page title="Clients" sub={<>Discovery and delivery for each client. <Link href="/admin/engineers" className="underline">Engineers</Link> · <Link href="/admin/candidates" className="underline">Candidates</Link> · <Link href="/admin/oversight" className="underline">Oversight</Link> · <Link href="/admin/instrumentation" className="underline">Instrumentation</Link></>}>
      {!!leads?.length && (
        <Section title={`New requests (${leads.length})`}>
          {leads.map(l => (
            <Card key={l.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] font-medium text-on-surface">{l.company || "No company"} <span className="font-normal text-on-surface-variant">· {l.contact_name} · {l.email}</span></p>
                  <p className="text-[13px] text-on-surface-variant mt-1">{l.outcome}</p>
                  <p className="text-[12px] text-on-surface-variant mt-1">{new Date(l.created_at).toLocaleString()} · {l.source}</p>
                </div>
                <div className="flex gap-2">
                  <form action={createClientFromLead.bind(null, l.id)}><button className={button}>Create client</button></form>
                  <form action={dismissLead.bind(null, l.id)}><button className={ghost}>Dismiss</button></form>
                </div>
              </div>
            </Card>
          ))}
        </Section>
      )}

      <Section title="New client">
        <form action={createCompany} className="flex flex-wrap gap-2">
          <input name="name" required placeholder="Company name" className={`${input} max-w-[260px]`} />
          <input name="website" placeholder="https://…" className={`${input} max-w-[260px]`} />
          <button className={button}>Create</button>
        </form>
      </Section>

      <Section title="All clients">
        {!companies?.length && <p className="text-[13px] text-on-surface-variant">No clients yet.</p>}
        {companies?.map(c => (
          <Card key={c.id}>
            <Link href={`/admin/clients/${c.id}`} className="text-[14px] font-medium text-on-surface hover:underline">{c.name}</Link>
            <span className="text-[12.5px] text-on-surface-variant ml-3">
              {c.website ?? ""}{c.discovery_sprint_cents === 0 ? " · design partner" : ""}
            </span>
          </Card>
        ))}
      </Section>

      <Section title="Default prices">
        <form action={updatePricingSettings} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <Field label="Discovery sprint ($)"><input name="sprint" defaultValue={(settings?.discovery_sprint_cents ?? 0) / 100} className={input} /></Field>
          <Field label="Continuous discovery ($/month)"><input name="monthly" defaultValue={(settings?.continuous_monthly_cents ?? 0) / 100} className={input} /></Field>
          <Field label="Margin on milestones (%)"><input name="margin" defaultValue={(settings?.margin_bps ?? 0) / 100} className={input} /></Field>
          <div className="mb-3"><button className={button}>Save</button></div>
        </form>
        <p className="text-[12.5px] text-on-surface-variant">
          Now: sprint {money(settings?.discovery_sprint_cents)}, continuous {money(settings?.continuous_monthly_cents)}/month, margin {(settings?.margin_bps ?? 0) / 100}%.
          Each client can override these on its own page.
        </p>
      </Section>
    </Page>
  );
}
