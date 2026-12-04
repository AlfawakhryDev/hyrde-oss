import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clientPriceCents, effectivePricing, money, rankEngineers } from "@/lib/fde";
import { Card, Field, Muted, Page, Section, button, ghost, input, textarea } from "@/components/fde/ui";
import SubmitButton from "@/components/fde/SubmitButton";
import {
  addInterview, addMember, addPainPoint, assignEngineer, buildTicket, deleteInterview, deletePainPoint,
  draftTicket, generateReport, markPaidOut, removeMember, repriceMilestone, reviewMilestone,
  updateCompany, updatePainPoint, updateReport, updateTicket,
} from "../actions";

export const metadata: Metadata = { title: "Client", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
// Report generation and milestone breakdown call Claude from these actions.
export const maxDuration = 300;

const TICKET_STATUSES = ["draft", "proposed", "approved", "in_build", "delivered", "rejected"];

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/admin/clients/${id}`);
  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (!isAdmin) redirect("/dashboard");
  // Admin confirmed; the service role also reads deliverables and payouts.
  const db = supabaseAdmin();
  if (!db) return <Page title="Client"><Muted>SUPABASE_SERVICE_ROLE_KEY is not configured.</Muted></Page>;

  const { data: company } = await db.from("client_companies").select("*").eq("id", id).maybeSingle();
  if (!company) notFound();

  const [{ data: settings }, { data: members }, { data: interviews }, { data: reports }, { data: points }, { data: tickets }, { data: engineers }] = await Promise.all([
    db.from("pricing_settings").select("*").single(),
    db.from("client_members").select("user_id").eq("company_id", id),
    db.from("customer_interviews").select("*").eq("company_id", id).order("created_at"),
    db.from("pain_reports").select("*").eq("company_id", id).order("created_at", { ascending: false }),
    db.from("pain_points").select("*").eq("company_id", id).order("created_at"),
    db.from("tickets").select("*").eq("company_id", id).order("created_at"),
    db.from("engineers").select("user_id, skills, status"),
  ]);
  const ticketIds = (tickets ?? []).map(t => t.id);
  const { data: projects } = ticketIds.length
    ? await db.from("projects").select("id, ticket_id").in("ticket_id", ticketIds)
    : { data: [] as { id: string; ticket_id: string }[] };
  const projectIds = (projects ?? []).map(p => p.id);
  const { data: tasks } = projectIds.length
    ? await db.from("tasks").select("id, project_id, title, brief, status, amount_cents, claimed_by_user_id, deliverable_text, price_approved_at, milestone_index")
        .in("project_id", projectIds).order("milestone_index")
    : { data: [] as never[] };
  const taskIds = (tasks ?? []).map(t => t.id);
  const [{ data: pricing }, { data: reviews }] = taskIds.length
    ? await Promise.all([
        db.from("milestone_pricing").select("*").in("task_id", taskIds),
        db.from("milestone_reviews").select("*").in("task_id", taskIds).order("created_at", { ascending: false }),
      ])
    : [{ data: [] as never[] }, { data: [] as never[] }];

  // Names for members and engineers. ponytail: one lookup per person; fine at this scale.
  const people = [...new Set([...(members ?? []).map(m => m.user_id), ...(engineers ?? []).map(e => e.user_id)])];
  const emails = Object.fromEntries(await Promise.all(people.map(async uid => {
    const { data } = await db.auth.admin.getUserById(uid);
    return [uid, data.user?.email ?? uid] as const;
  })));

  const prices = effectivePricing(settings!, company);
  const pricingByTask = Object.fromEntries((pricing ?? []).map(p => [p.task_id, p]));
  const lastReview = (taskId: string) => (reviews ?? []).find(r => r.task_id === taskId);

  return (
    <Page title={company.name} sub={<><Link href="/admin/clients" className="underline">← Clients</Link> · sprint {money(prices.discovery_sprint_cents)} · continuous {money(prices.continuous_monthly_cents)}/month · margin {prices.margin_bps / 100}%</>}>
      <Section title="Client settings">
        <form action={updateCompany.bind(null, id)} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <Field label="Name"><input name="name" defaultValue={company.name} className={input} /></Field>
          <Field label="Website"><input name="website" defaultValue={company.website ?? ""} className={input} /></Field>
          <Field label="Sprint ($, blank = default, 0 = design partner)"><input name="sprint" defaultValue={company.discovery_sprint_cents == null ? "" : company.discovery_sprint_cents / 100} className={input} /></Field>
          <Field label="Continuous ($/month, blank = default)"><input name="monthly" defaultValue={company.continuous_monthly_cents == null ? "" : company.continuous_monthly_cents / 100} className={input} /></Field>
          <Field label="Margin (%, blank = default)"><input name="margin" defaultValue={company.margin_bps == null ? "" : company.margin_bps / 100} className={input} /></Field>
          <div className="mb-3"><button className={button}>Save</button></div>
        </form>
        <div className="mt-2">
          <p className="text-[13px] text-on-surface mb-2">People who can see this client&apos;s portal:</p>
          {(members ?? []).map(m => (
            <form key={m.user_id} action={removeMember.bind(null, id, m.user_id)} className="flex items-center gap-3 mb-1">
              <span className="text-[13px]">{emails[m.user_id]}</span>
              <button className="text-[12px] text-on-surface-variant hover:text-error">Remove</button>
            </form>
          ))}
          <form action={addMember.bind(null, id)} className="flex gap-2 mt-2">
            <input name="email" type="email" required placeholder="founder@client.com (must have signed up)" className={`${input} max-w-[340px]`} />
            <button className={ghost}>Add</button>
          </form>
        </div>
      </Section>

      <Section title={`1. Discover: customer interviews (${interviews?.length ?? 0})`}>
        {(interviews ?? []).map((iv, i) => (
          <Card key={iv.id}>
            <div className="flex justify-between gap-3">
              <div className="text-[13.5px] font-medium">#{i + 1} {iv.interviewee_name ?? "Unnamed"}{iv.interviewee_role ? `, ${iv.interviewee_role}` : ""}{iv.account_name ? ` · ${iv.account_name}` : ""}</div>
              <form action={deleteInterview.bind(null, id, iv.id)}><button className="text-[12px] text-on-surface-variant hover:text-error">Delete</button></form>
            </div>
            <Muted>{iv.held_on ?? "No date"} · {iv.consent ? "recording consent recorded" : "no consent recorded"}</Muted>
            {iv.notes && <p className="text-[13px] whitespace-pre-wrap mt-2">{iv.notes}</p>}
            {iv.transcript && (
              <details className="mt-2"><summary className="text-[12.5px] cursor-pointer">Transcript ({iv.transcript.length.toLocaleString()} characters)</summary>
                <pre className="text-[12px] whitespace-pre-wrap mt-2 max-h-[320px] overflow-auto">{iv.transcript}</pre>
              </details>
            )}
          </Card>
        ))}
        <details className="mt-2">
          <summary className="text-[13px] font-medium cursor-pointer">Log an interview</summary>
          <form action={addInterview.bind(null, id)} className="mt-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Field label="Interviewee"><input name="name" className={input} /></Field>
              <Field label="Role"><input name="role" className={input} /></Field>
              <Field label="Their company (account)"><input name="account" className={input} /></Field>
              <Field label="Date"><input name="held_on" type="date" className={input} /></Field>
            </div>
            <Field label="Notes"><textarea name="notes" rows={4} className={textarea} /></Field>
            <Field label="Transcript (paste) or upload a .txt / .vtt file"><textarea name="transcript" rows={6} className={textarea} /></Field>
            <input name="file" type="file" accept=".txt,.vtt,.srt,.md" className="text-[13px] mb-3" />
            <label className="flex items-center gap-2 text-[13px] mb-3"><input type="checkbox" name="consent" /> The interviewee agreed to be recorded</label>
            <button className={button}>Save interview</button>
          </form>
        </details>
      </Section>

      <Section title="2. Quantify: pain report">
        <form action={generateReport.bind(null, id)} className="mb-4">
          <SubmitButton className={button} pending="Reading the interviews… (up to a minute)">
            Draft a report from {interviews?.length ?? 0} interview{interviews?.length === 1 ? "" : "s"}
          </SubmitButton>
        </form>
        {(reports ?? []).map(r => (
          <Card key={r.id}>
            <form action={updateReport.bind(null, id, r.id)}>
              <Field label={`Summary · ${new Date(r.created_at).toLocaleDateString()} · ${r.model ?? "manual"}`}>
                <textarea name="summary" rows={5} defaultValue={r.summary} className={textarea} />
              </Field>
              <label className="flex items-center gap-2 text-[13px] mb-3"><input type="checkbox" name="published" defaultChecked={!!r.published_at} /> Published to the client</label>
              <button className={ghost}>Save</button>
            </form>
          </Card>
        ))}
        <p className="text-[13px] text-on-surface mt-4 mb-2">Pain points ({points?.length ?? 0}). The client sees only published ones.</p>
        {(points ?? []).map(p => (
          <Card key={p.id}>
            <details>
              <summary className="cursor-pointer text-[13.5px] font-medium">
                {p.status === "published" ? "● " : "○ "}{p.title}
                <span className="font-normal text-on-surface-variant"> · {p.hours_lost_per_week ?? "?"} h/week · {p.accounts_affected ?? "?"} accounts · {money(p.revenue_at_risk_cents)} at risk{p.ai_generated ? " · AI draft" : ""}</span>
              </summary>
              <PainPointForm action={updatePainPoint.bind(null, id, p.id)} p={p} />
              <div className="flex gap-2">
                <form action={draftTicket.bind(null, id, p.id)}><SubmitButton className={ghost} pending="Writing the ticket…">Draft a ticket from this</SubmitButton></form>
                <form action={deletePainPoint.bind(null, id, p.id)}><button className={ghost}>Delete</button></form>
              </div>
            </details>
          </Card>
        ))}
        <details className="mt-2">
          <summary className="text-[13px] font-medium cursor-pointer">Add a pain point by hand</summary>
          <PainPointForm action={addPainPoint.bind(null, id)} />
        </details>
      </Section>

      <Section title={`3. Spec: tickets (${tickets?.length ?? 0})`}>
        <p className="text-[13px] mb-3">
          Export: <a href={`/admin/clients/${id}/export?format=md`} className="underline">Markdown</a> · <a href={`/admin/clients/${id}/export?format=csv`} className="underline">CSV for Linear or Jira</a>.
          Set a ticket to <em>proposed</em> to show it to the client for approval.
        </p>
        {(tickets ?? []).map(t => (
          <Card key={t.id}>
            <details>
              <summary className="cursor-pointer text-[13.5px] font-medium">{t.title} <span className="font-normal text-on-surface-variant">· {t.status}</span></summary>
              <form action={updateTicket.bind(null, id, t.id)} className="mt-3">
                <Field label="Title"><input name="title" defaultValue={t.title} className={input} /></Field>
                <Field label="Problem"><textarea name="problem" rows={4} defaultValue={t.problem ?? ""} className={textarea} /></Field>
                <Field label="Acceptance criteria"><textarea name="acceptance_criteria" rows={5} defaultValue={t.acceptance_criteria ?? ""} className={textarea} /></Field>
                <Field label="Integrations (comma-separated)"><input name="integrations" defaultValue={t.integrations.join(", ")} className={input} /></Field>
                <Field label="Status">
                  <select name="status" defaultValue={t.status} className={input}>
                    {TICKET_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
                <button className={ghost}>Save ticket</button>
              </form>
            </details>
            {t.status === "approved" && (
              <form action={buildTicket.bind(null, id, t.id)} className="mt-3">
                <SubmitButton className={button} pending="Breaking it into milestones…">Break into milestones</SubmitButton>
              </form>
            )}
          </Card>
        ))}
      </Section>

      <Section title="4. Build: milestones">
        {!tasks?.length && <Muted>Milestones appear here once an approved ticket is broken down.</Muted>}
        {(tickets ?? []).filter(t => (projects ?? []).some(p => p.ticket_id === t.id)).map(t => {
          const projectId = projects!.find(p => p.ticket_id === t.id)!.id;
          const ranked = rankEngineers(engineers ?? [], t.integrations);
          return (
            <div key={t.id} className="mb-6">
              <p className="text-[14px] font-medium mb-2">{t.title}</p>
              {(tasks ?? []).filter(m => m.project_id === projectId).map(m => {
                const mp = pricingByTask[m.id];
                const review = lastReview(m.id);
                return (
                  <Card key={m.id}>
                    <div className="text-[13.5px] font-medium">{m.milestone_index}. {m.title} <span className="font-normal text-on-surface-variant">· {m.status}</span></div>
                    <Muted>
                      Engineer payout {money(mp?.payout_cents)} · client price {mp ? money(clientPriceCents(mp.payout_cents, mp.margin_bps)) : "—"} ·{" "}
                      {m.price_approved_at ? "price approved by client" : "awaiting client price approval"}
                      {mp?.paid_out_at ? ` · paid out (${mp.payout_reference ?? "no reference"})` : ""}
                    </Muted>
                    <details className="mt-2"><summary className="text-[12.5px] cursor-pointer">Brief</summary><p className="text-[13px] whitespace-pre-wrap mt-1">{m.brief}</p></details>

                    <div className="flex flex-wrap gap-4 mt-3">
                      {!m.price_approved_at && (
                        <form action={repriceMilestone.bind(null, id, m.id)} className="flex gap-2">
                          <input name="payout" placeholder="Payout $" className={`${input} w-[120px]`} />
                          <button className={ghost}>Reprice</button>
                        </form>
                      )}
                      <form action={assignEngineer.bind(null, id, m.id)} className="flex gap-2">
                        <select name="engineer" defaultValue={m.claimed_by_user_id ?? ""} className={`${input} w-[280px]`}>
                          <option value="">Pick an engineer…</option>
                          {ranked.map(e => <option key={e.user_id} value={e.user_id}>{emails[e.user_id]} · {e.overlap} skill match{e.overlap === 1 ? "" : "es"}</option>)}
                        </select>
                        <button className={ghost}>{m.claimed_by_user_id ? "Reassign" : "Assign"}</button>
                      </form>
                    </div>

                    {m.deliverable_text && (
                      <div className="mt-3 rounded-lg bg-surface-container p-3">
                        <p className="text-[12.5px] text-on-surface-variant mb-1">Delivered work (the client sees it only after you approve):</p>
                        <p className="text-[13px] whitespace-pre-wrap">{m.deliverable_text}</p>
                      </div>
                    )}
                    {review && <Muted>Last review: {review.decision.replace("_", " ")}{review.notes ? `: ${review.notes}` : ""}</Muted>}
                    <form action={reviewMilestone.bind(null, id, m.id)} className="flex flex-wrap gap-2 mt-3">
                      <input name="notes" placeholder="Review notes" className={`${input} max-w-[360px]`} />
                      <button name="decision" value="approved" className={button}>Approve for client</button>
                      <button name="decision" value="changes_requested" className={ghost}>Request changes</button>
                    </form>
                    {!mp?.paid_out_at && review?.decision === "approved" && (
                      <form action={markPaidOut.bind(null, id, m.id)} className="flex gap-2 mt-3">
                        <input name="reference" placeholder="Wise / Payoneer reference" className={`${input} max-w-[260px]`} />
                        <button className={ghost}>Record payout</button>
                      </form>
                    )}
                  </Card>
                );
              })}
            </div>
          );
        })}
      </Section>
    </Page>
  );
}

interface PainPointValues {
  title?: string; description?: string | null; evidence_quote?: string | null;
  hours_lost_per_week?: number | null; accounts_affected?: number | null; workaround_tools?: string | null;
  workaround_cost_cents_month?: number | null; revenue_at_risk_cents?: number | null; status?: string;
}

function PainPointForm({ action, p = {} }: { action: (fd: FormData) => Promise<void>; p?: PainPointValues }) {
  const dollars = (c: number | null | undefined) => (c == null ? "" : c / 100);
  return (
    <form action={action} className="mt-3">
      <Field label="Title"><input name="title" required defaultValue={p.title ?? ""} className={input} /></Field>
      <Field label="Description"><textarea name="description" rows={3} defaultValue={p.description ?? ""} className={textarea} /></Field>
      <Field label="Evidence (quote)"><textarea name="evidence_quote" rows={2} defaultValue={p.evidence_quote ?? ""} className={textarea} /></Field>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Field label="Hours lost / week"><input name="hours" defaultValue={p.hours_lost_per_week ?? ""} className={input} /></Field>
        <Field label="Accounts affected"><input name="accounts" defaultValue={p.accounts_affected ?? ""} className={input} /></Field>
        <Field label="Workaround tools"><input name="tools" defaultValue={p.workaround_tools ?? ""} className={input} /></Field>
        <Field label="Tools cost ($/month)"><input name="tools_cost" defaultValue={dollars(p.workaround_cost_cents_month)} className={input} /></Field>
        <Field label="Revenue at risk ($)"><input name="revenue" defaultValue={dollars(p.revenue_at_risk_cents)} className={input} /></Field>
      </div>
      <label className="flex items-center gap-2 text-[13px] mb-3"><input type="checkbox" name="published" defaultChecked={p.status === "published"} /> Published to the client</label>
      <button className={ghost}>Save pain point</button>
    </form>
  );
}
