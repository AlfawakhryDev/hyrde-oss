import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clientPriceCents, effectivePricing, money } from "@/lib/fde";
import { stripeConfigured } from "@/lib/stripe";
import { Card, Field, Muted, Page, Section, button, ghost, input, textarea } from "@/components/fde/ui";
import { approveMilestonePrice, approveTicket, pay, setUpCompany } from "./actions";

export const metadata: Metadata = { title: "Your Hyrde portal", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// The client's view. Membership is checked with the client's own session
// (RLS); after that the server reads with the service role so it can compute
// prices without ever sending the engineer payout to the browser.
export default async function PortalPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/portal");
  const { data: memberships } = await supabase.from("client_members").select("company_id").eq("user_id", user.id);
  const companyId = memberships?.[0]?.company_id;
  const { paid } = await searchParams;
  if (!companyId) {
    return (
      <Page title="Set up your portal" sub="One step. Your Hyrde contact takes it from here and schedules the discovery calls with your customers.">
        <form action={setUpCompany} className="max-w-[520px]">
          <Field label="Company name"><input name="company" required className={input} /></Field>
          <Field label="Website"><input name="website" placeholder="https://" className={input} /></Field>
          <Field label="What do your customers complain about most? (optional)"><textarea name="problem" rows={3} className={textarea} /></Field>
          <button className={button}>Create my portal</button>
        </form>
        <div className="mt-6"><Muted>Joining a company that already works with Hyrde? Ask your Hyrde contact to add you instead.</Muted></div>
      </Page>
    );
  }
  const db = supabaseAdmin();
  if (!db) return <Page title="Your portal"><Muted>The portal isn&apos;t configured.</Muted></Page>;

  const [{ data: company }, { data: settings }, { data: report }, { data: points }, { data: tickets }, { data: payments }] = await Promise.all([
    db.from("client_companies").select("*").eq("id", companyId).single(),
    db.from("pricing_settings").select("*").single(),
    db.from("pain_reports").select("summary, published_at").eq("company_id", companyId).not("published_at", "is", null)
      .order("published_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("pain_points").select("*").eq("company_id", companyId).eq("status", "published").order("revenue_at_risk_cents", { ascending: false, nullsFirst: false }),
    db.from("tickets").select("*").eq("company_id", companyId).neq("status", "draft").order("created_at"),
    db.from("stripe_payments").select("kind, task_id, status").eq("company_id", companyId),
  ]);
  const prices = effectivePricing(settings!, company!);
  const isPaid = (kind: string, taskId?: string) => (payments ?? []).some(p => p.kind === kind && p.status === "paid" && (!taskId || p.task_id === taskId));

  const ticketIds = (tickets ?? []).map(t => t.id);
  const { data: projects } = ticketIds.length ? await db.from("projects").select("id, ticket_id").in("ticket_id", ticketIds) : { data: [] as { id: string; ticket_id: string }[] };
  const projectIds = (projects ?? []).map(p => p.id);
  const { data: tasks } = projectIds.length
    ? await db.from("tasks").select("id, project_id, title, status, deliverable_text, price_approved_at, milestone_index").in("project_id", projectIds).order("milestone_index")
    : { data: [] as never[] };
  const taskIds = (tasks ?? []).map(t => t.id);
  const [{ data: pricing }, { data: reviews }] = taskIds.length
    ? await Promise.all([
        db.from("milestone_pricing").select("task_id, payout_cents, margin_bps").in("task_id", taskIds),
        db.from("milestone_reviews").select("task_id, decision, created_at").in("task_id", taskIds).order("created_at", { ascending: false }),
      ])
    : [{ data: [] as never[] }, { data: [] as never[] }];
  const priceOf = (taskId: string) => { const p = (pricing ?? []).find(x => x.task_id === taskId); return p ? clientPriceCents(p.payout_cents, p.margin_bps) : null; };
  // Same rule as get_task_full: only the latest review counts, and it must be an approval.
  const reviewed = (taskId: string) => (reviews ?? []).find(r => r.task_id === taskId)?.decision === "approved";

  return (
    <Page title={company!.name} sub="Your discovery findings, the tickets we propose, and the work in progress.">
      {paid && <p className="text-[14px] mb-6">Payment received. Thank you.</p>}

      <Section title="Discovery">
        {!stripeConfigured() ? (
          <Muted>
            Discovery sprint {money(prices.discovery_sprint_cents)}{prices.continuous_monthly_cents > 0 ? ` · continuous discovery ${money(prices.continuous_monthly_cents)}/month` : ""}. We invoice you directly.
          </Muted>
        ) : (
        <div className="flex flex-wrap gap-3 items-center">
          {prices.discovery_sprint_cents > 0 && (isPaid("discovery")
            ? <Muted>Discovery sprint paid.</Muted>
            : <form action={pay.bind(null, companyId, "discovery", undefined)}><button className={button}>Pay discovery sprint · {money(prices.discovery_sprint_cents)}</button></form>)}
          {prices.continuous_monthly_cents > 0 && (isPaid("subscription")
            ? <Muted>Continuous discovery active.</Muted>
            : <form action={pay.bind(null, companyId, "subscription", undefined)}><button className={ghost}>Start continuous discovery · {money(prices.continuous_monthly_cents)}/month</button></form>)}
        </div>
        )}
      </Section>

      <Section title="Pain report">
        {report ? <p className="text-[14px] whitespace-pre-wrap mb-4">{report.summary}</p> : <Muted>Your report will appear here after the discovery calls.</Muted>}
        {(points ?? []).map(p => (
          <Card key={p.id}>
            <p className="text-[14px] font-medium">{p.title}</p>
            {p.description && <p className="text-[13.5px] mt-1">{p.description}</p>}
            <Muted>
              {[p.hours_lost_per_week != null && `${p.hours_lost_per_week} hours lost per week`,
                p.accounts_affected != null && `${p.accounts_affected} accounts affected`,
                p.workaround_tools && `workaround: ${p.workaround_tools}${p.workaround_cost_cents_month != null ? ` (${money(p.workaround_cost_cents_month)}/month)` : ""}`,
                p.revenue_at_risk_cents != null && `${money(p.revenue_at_risk_cents)} revenue at risk`,
              ].filter(Boolean).join(" · ")}
            </Muted>
            {p.evidence_quote && <blockquote className="text-[13px] italic mt-2 border-l-2 border-border-crisp pl-3">“{p.evidence_quote}”</blockquote>}
          </Card>
        ))}
      </Section>

      <Section title="Tickets">
        {!tickets?.length && <Muted>No tickets proposed yet.</Muted>}
        {(tickets ?? []).map(t => {
          const project = (projects ?? []).find(p => p.ticket_id === t.id);
          const milestones = (tasks ?? []).filter(m => m.project_id === project?.id);
          return (
            <Card key={t.id}>
              <p className="text-[14px] font-medium">{t.title} <span className="font-normal text-on-surface-variant">· {t.status.replace("_", " ")}</span></p>
              {t.problem && <p className="text-[13.5px] whitespace-pre-wrap mt-1">{t.problem}</p>}
              {t.acceptance_criteria && <p className="text-[13px] whitespace-pre-wrap mt-2">{t.acceptance_criteria}</p>}
              {t.status === "proposed" && (
                <form action={approveTicket.bind(null, t.id)} className="mt-3"><button className={button}>Approve for building</button></form>
              )}
              {milestones.map(m => {
                const price = priceOf(m.id);
                return (
                  <div key={m.id} className="mt-3 rounded-lg bg-surface-container p-3">
                    <p className="text-[13.5px]">{m.milestone_index}. {m.title} · {money(price)}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {!m.price_approved_at
                        ? <form action={approveMilestonePrice.bind(null, m.id)}><button className={ghost}>Approve price</button></form>
                        : isPaid("milestone", m.id)
                          ? <Muted>Paid.</Muted>
                          : stripeConfigured()
                            ? <form action={pay.bind(null, companyId, "milestone", m.id)}><button className={ghost}>Pay {money(price)}</button></form>
                            : <Muted>Price approved. We&apos;ll invoice you.</Muted>}
                    </div>
                    {reviewed(m.id) && m.deliverable_text
                      ? <div className="mt-2"><p className="text-[12.5px] text-on-surface-variant">Delivered and reviewed by Hyrde:</p><p className="text-[13px] whitespace-pre-wrap">{m.deliverable_text}</p></div>
                      : <Muted>{m.status === "open" ? "Not started." : "In progress. You'll see the work here once Hyrde has reviewed it."}</Muted>}
                  </div>
                );
              })}
            </Card>
          );
        })}
      </Section>
    </Page>
  );
}
