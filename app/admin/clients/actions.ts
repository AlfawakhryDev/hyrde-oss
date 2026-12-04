"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { MODEL, structured } from "@/lib/ai";
import { effectivePricing, parseDollarsToCents } from "@/lib/fde";
import { CATEGORY_RATE_USD, priceMilestone } from "@/lib/pricing";

// Every action re-checks admin itself: a server action is a public endpoint
// whatever page renders it. After the check, writes use the service role.
async function requireAdmin() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Log in first.");
  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (!isAdmin) throw new Error("Admins only.");
  const db = supabaseAdmin();
  if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  return { db, userId: user.id };
}

// supabase-js returns errors instead of throwing; never let one pass silently.
function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim() || null;
const done = (companyId: string) => revalidatePath(`/admin/clients/${companyId}`);

function percentToBps(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").replace(/[%\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : null;
}

// ── Pricing and clients ───────────────────────────────────────────────

export async function updatePricingSettings(fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("pricing_settings").update({
    discovery_sprint_cents: parseDollarsToCents(fd.get("sprint")) ?? 0,
    continuous_monthly_cents: parseDollarsToCents(fd.get("monthly")) ?? 0,
    margin_bps: percentToBps(fd.get("margin")) ?? 0,
    updated_at: new Date().toISOString(),
  }).eq("id", true));
  revalidatePath("/admin/clients");
}

export async function createCompany(fd: FormData) {
  const { db } = await requireAdmin();
  const name = text(fd, "name");
  if (!name) throw new Error("A company name is required.");
  const { data } = check(await db.from("client_companies").insert({ name, website: text(fd, "website") }).select("id").single());
  redirect(`/admin/clients/${data!.id}`);
}

export async function updateCompany(companyId: string, fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("client_companies").update({
    name: text(fd, "name") ?? "Unnamed",
    website: text(fd, "website"),
    discovery_sprint_cents: parseDollarsToCents(fd.get("sprint")),
    continuous_monthly_cents: parseDollarsToCents(fd.get("monthly")),
    margin_bps: percentToBps(fd.get("margin")),
  }).eq("id", companyId));
  done(companyId);
}

/** A request from the homepage form becomes a client; its sender is linked once they sign up. */
export async function createClientFromLead(leadId: string) {
  const { db } = await requireAdmin();
  const { data: lead } = check(await db.from("leads").select("company, email").eq("id", leadId).single());
  const domain = lead!.email.split("@")[1];
  const { data } = check(await db.from("client_companies")
    .insert({ name: lead!.company || domain, website: domain ? `https://${domain}` : null }).select("id").single());
  check(await db.from("leads").update({ status: "converted" }).eq("id", leadId));
  redirect(`/admin/clients/${data!.id}`);
}

export async function dismissLead(leadId: string) {
  const { db } = await requireAdmin();
  check(await db.from("leads").update({ status: "dismissed" }).eq("id", leadId));
  revalidatePath("/admin/clients");
}

/** Links an existing account. The person signs up first; we never create accounts for them. */
export async function addMember(companyId: string, fd: FormData) {
  const { db } = await requireAdmin();
  const email = text(fd, "email")?.toLowerCase();
  if (!email) throw new Error("An email is required.");
  // ponytail: scans every user page; fine for hundreds of accounts, add an email RPC past that.
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    const found = data.users.find(u => u.email?.toLowerCase() === email);
    if (found) {
      check(await db.from("client_members").upsert({ company_id: companyId, user_id: found.id }));
      return done(companyId);
    }
    if (data.users.length < 1000) break;
  }
  throw new Error(`No account uses ${email}. Ask them to sign up at hyrde.net/signup first.`);
}

export async function removeMember(companyId: string, userId: string) {
  const { db } = await requireAdmin();
  check(await db.from("client_members").delete().eq("company_id", companyId).eq("user_id", userId));
  done(companyId);
}

// ── Discovery ─────────────────────────────────────────────────────────

export async function addInterview(companyId: string, fd: FormData) {
  const { db, userId } = await requireAdmin();
  const file = fd.get("file");
  const fromFile = file instanceof File && file.size > 0 ? await file.text() : "";
  check(await db.from("customer_interviews").insert({
    company_id: companyId,
    interviewee_name: text(fd, "name"),
    interviewee_role: text(fd, "role"),
    account_name: text(fd, "account"),
    held_on: text(fd, "held_on"),
    consent: fd.get("consent") === "on",
    notes: text(fd, "notes"),
    transcript: text(fd, "transcript") ?? (fromFile.trim() || null),
    created_by: userId,
  }));
  done(companyId);
}

export async function deleteInterview(companyId: string, id: string) {
  const { db } = await requireAdmin();
  check(await db.from("customer_interviews").delete().eq("id", id));
  done(companyId);
}

interface DraftPainPoint {
  title: string;
  description: string;
  evidence_quote: string;
  interview_number: number;
  hours_lost_per_week: number | null;
  accounts_affected: number | null;
  workaround_tools: string | null;
  workaround_cost_usd_per_month: number | null;
  revenue_at_risk_usd: number | null;
}

const REPORT_SYSTEM = `You analyse discovery interviews that Hyrde ran with the customers of a B2B software company in US real estate or construction. Hyrde builds fixes for that software company, so it needs to know which customer problems cost the most.

Write a short summary for the software company's founders, then list each distinct pain point.

Rules that matter more than fluency:
- Every pain point needs a verbatim evidence_quote from a transcript or notes, and the interview_number it came from.
- Numbers only when an interviewee said them or they follow by plain arithmetic from what was said. Otherwise use null. Never estimate, never fill a gap with a typical value. An empty field is useful; an invented one misleads the client.
- Merge the same problem raised by several customers into one pain point, and say in the description how many raised it.
- Name the tools people use as workarounds (spreadsheets, a second product, a person) in workaround_tools.
- Plain language, no hype.`;

const REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "pain_points"],
  properties: {
    summary: { type: "string" },
    pain_points: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description", "evidence_quote", "interview_number", "hours_lost_per_week",
          "accounts_affected", "workaround_tools", "workaround_cost_usd_per_month", "revenue_at_risk_usd"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          evidence_quote: { type: "string" },
          interview_number: { type: "integer" },
          hours_lost_per_week: { type: ["number", "null"] },
          accounts_affected: { type: ["integer", "null"] },
          workaround_tools: { type: ["string", "null"] },
          workaround_cost_usd_per_month: { type: ["number", "null"] },
          revenue_at_risk_usd: { type: ["number", "null"] },
        },
      },
    },
  },
} as const;

const toCents = (usd: number | null) => (usd == null || usd < 0 ? null : Math.round(usd * 100));

/** Drafts a report from every interview. Nothing reaches the client until an admin publishes it. */
export async function generateReport(companyId: string) {
  const { db, userId } = await requireAdmin();
  const { data: company } = check(await db.from("client_companies").select("name").eq("id", companyId).single());
  const { data: interviews } = check(await db.from("customer_interviews")
    .select("id, interviewee_name, interviewee_role, account_name, held_on, notes, transcript")
    .eq("company_id", companyId).order("created_at"));
  if (!interviews?.length) throw new Error("Log at least one interview first.");

  const input = interviews.map((iv, i) => [
    `### Interview ${i + 1}: ${iv.interviewee_name ?? "unnamed"}, ${iv.interviewee_role ?? "role unknown"}, account ${iv.account_name ?? "unknown"}, ${iv.held_on ?? "date unknown"}`,
    iv.notes ? `Notes:\n${iv.notes}` : "",
    iv.transcript ? `Transcript:\n${iv.transcript}` : "",
  ].filter(Boolean).join("\n\n")).join("\n\n");

  const out = await structured<{ summary: string; pain_points: DraftPainPoint[] }>(
    REPORT_SYSTEM, `Software company: ${company!.name}\n\n${input}`, REPORT_SCHEMA);

  const { data: report } = check(await db.from("pain_reports")
    .insert({ company_id: companyId, summary: out.summary, model: MODEL, created_by: userId }).select("id").single());
  if (out.pain_points.length) {
    check(await db.from("pain_points").insert(out.pain_points.map(p => ({
      company_id: companyId,
      report_id: report!.id,
      interview_id: interviews[p.interview_number - 1]?.id ?? null,
      title: p.title,
      description: p.description,
      evidence_quote: p.evidence_quote,
      hours_lost_per_week: p.hours_lost_per_week != null && p.hours_lost_per_week >= 0 ? p.hours_lost_per_week : null,
      accounts_affected: p.accounts_affected != null && p.accounts_affected >= 0 ? p.accounts_affected : null,
      workaround_tools: p.workaround_tools,
      workaround_cost_cents_month: toCents(p.workaround_cost_usd_per_month),
      revenue_at_risk_cents: toCents(p.revenue_at_risk_usd),
      ai_generated: true,
    }))));
  }
  done(companyId);
}

export async function updateReport(companyId: string, reportId: string, fd: FormData) {
  const { db } = await requireAdmin();
  const publish = fd.get("published") === "on";
  check(await db.from("pain_reports").update({
    summary: text(fd, "summary") ?? "",
    published_at: publish ? new Date().toISOString() : null,
  }).eq("id", reportId));
  done(companyId);
}

function painPointFields(fd: FormData) {
  const num = (k: string) => { const s = text(fd, k); const n = s == null ? NaN : Number(s); return Number.isFinite(n) && n >= 0 ? n : null; };
  return {
    title: text(fd, "title") ?? "Untitled",
    description: text(fd, "description"),
    evidence_quote: text(fd, "evidence_quote"),
    hours_lost_per_week: num("hours"),
    accounts_affected: num("accounts") == null ? null : Math.round(num("accounts")!),
    workaround_tools: text(fd, "tools"),
    workaround_cost_cents_month: parseDollarsToCents(fd.get("tools_cost")),
    revenue_at_risk_cents: parseDollarsToCents(fd.get("revenue")),
    status: fd.get("published") === "on" ? "published" : "draft",
  };
}

export async function addPainPoint(companyId: string, fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("pain_points").insert({ company_id: companyId, ...painPointFields(fd) }));
  done(companyId);
}

export async function updatePainPoint(companyId: string, id: string, fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("pain_points").update(painPointFields(fd)).eq("id", id));
  done(companyId);
}

export async function deletePainPoint(companyId: string, id: string) {
  const { db } = await requireAdmin();
  check(await db.from("pain_points").delete().eq("id", id));
  done(companyId);
}

// ── Tickets ───────────────────────────────────────────────────────────

const TICKET_SYSTEM = `You turn a quantified customer pain point into one build-ready engineering ticket for a B2B software product in US real estate or construction.

- title: imperative, under 80 characters.
- problem: who is affected, what they do today, what it costs them. Use only the facts given.
- acceptance_criteria: a short list, one line per criterion starting with "- ", each one testable by someone who was not in the room.
- integrations: the third-party systems the work touches (for example QuickBooks, Procore, AppFolio, Yardi, receipt OCR). Empty if none.
Do not invent requirements the pain point does not support; if something must be decided, write it as a criterion phrased as an open question.`;

const TICKET_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "problem", "acceptance_criteria", "integrations"],
  properties: {
    title: { type: "string" },
    problem: { type: "string" },
    acceptance_criteria: { type: "string" },
    integrations: { type: "array", items: { type: "string" } },
  },
} as const;

export async function draftTicket(companyId: string, painPointId: string) {
  const { db } = await requireAdmin();
  const { data: p } = check(await db.from("pain_points").select("*").eq("id", painPointId).single());
  const t = await structured<{ title: string; problem: string; acceptance_criteria: string; integrations: string[] }>(
    TICKET_SYSTEM, JSON.stringify(p, null, 1), TICKET_SCHEMA);
  check(await db.from("tickets").insert({ company_id: companyId, pain_point_id: painPointId, ...t }));
  done(companyId);
}

export async function updateTicket(companyId: string, id: string, fd: FormData) {
  const { db } = await requireAdmin();
  const status = String(fd.get("status") ?? "draft");
  check(await db.from("tickets").update({
    title: text(fd, "title") ?? "Untitled",
    problem: text(fd, "problem"),
    acceptance_criteria: text(fd, "acceptance_criteria"),
    integrations: String(fd.get("integrations") ?? "").split(",").map(s => s.trim()).filter(Boolean),
    status,
  }).eq("id", id));
  done(companyId);
}

// ── Build: milestones, matching, review ──────────────────────────────

const CATEGORIES = Object.keys(CATEGORY_RATE_USD);

const MILESTONE_SYSTEM = `You break an approved engineering ticket into milestones. Each milestone is delivered by one engineer and reviewed on its own, so each must produce something a reviewer can check against the ticket's acceptance criteria.

- 1 to 6 milestones, in delivery order. Prefer fewer.
- hours: honest effort for a competent engineer who knows the integration, not a padded quote.
- seniority: junior, mid or senior, by the hardest part of the milestone.
- Do not price anything; price is computed from hours.`;

const MILESTONE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["milestones"],
  properties: {
    milestones: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description", "category", "hours", "seniority"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          category: { type: "string", enum: CATEGORIES },
          hours: { type: "number" },
          seniority: { type: "string", enum: ["junior", "mid", "senior"] },
        },
      },
    },
  },
} as const;

/**
 * Approved ticket → project + one task per milestone. tasks.amount_cents is the
 * engineer's payout (it is what their dashboard shows); the client price is
 * payout + margin, computed on the server and shown only in the client portal.
 */
export async function buildTicket(companyId: string, ticketId: string) {
  const { db, userId } = await requireAdmin();
  const { data: ticket } = check(await db.from("tickets").select("*").eq("id", ticketId).single());
  if (ticket!.status !== "approved") throw new Error("The client has to approve the ticket first.");

  const [{ data: settings }, { data: company }] = await Promise.all([
    db.from("pricing_settings").select("*").single(),
    db.from("client_companies").select("discovery_sprint_cents, continuous_monthly_cents, margin_bps").eq("id", companyId).single(),
  ]);
  const { margin_bps } = effectivePricing(settings!, company!);

  const { milestones } = await structured<{ milestones: { title: string; description: string; category: string; hours: number; seniority: string }[] }>(
    MILESTONE_SYSTEM,
    `Ticket: ${ticket!.title}\n\nProblem:\n${ticket!.problem ?? ""}\n\nAcceptance criteria:\n${ticket!.acceptance_criteria ?? ""}\n\nIntegrations: ${ticket!.integrations.join(", ") || "none"}`,
    MILESTONE_SCHEMA);
  if (!milestones.length) throw new Error("No milestones came back. Try again.");

  const { data: project } = check(await db.from("projects").insert({
    poster_id: userId, title: ticket!.title, outcome_brief: ticket!.problem ?? ticket!.title,
    milestone_total: milestones.length, ticket_id: ticketId,
  }).select("id").single());

  for (const [i, m] of milestones.entries()) {
    const price = priceMilestone(m.category, m.hours, m.seniority);
    const payout = price.midUsd * 100;
    const { data: task } = check(await db.from("tasks").insert({
      poster_id: userId, title: m.title, brief: `${m.description}\n\n${price.basis}`, category: m.category,
      status: "open", origin: "human", amount_cents: payout,
      project_id: project!.id, milestone_index: i + 1, milestone_total: milestones.length,
    }).select("id").single());
    check(await db.from("milestone_pricing").insert({ task_id: task!.id, payout_cents: payout, margin_bps }));
  }
  check(await db.from("tickets").update({ status: "in_build" }).eq("id", ticketId));
  done(companyId);
}

/** Admin changes the engineer payout; the client price follows. Only before the client approves it. */
export async function repriceMilestone(companyId: string, taskId: string, fd: FormData) {
  const { db } = await requireAdmin();
  const payout = parseDollarsToCents(fd.get("payout"));
  if (payout == null) throw new Error("Enter a payout.");
  const { data: task } = check(await db.from("tasks").select("price_approved_at").eq("id", taskId).single());
  if (task!.price_approved_at) throw new Error("The client already approved this price.");
  check(await db.from("milestone_pricing").update({ payout_cents: payout }).eq("task_id", taskId));
  check(await db.from("tasks").update({ amount_cents: payout }).eq("id", taskId));
  done(companyId);
}

export async function assignEngineer(companyId: string, taskId: string, fd: FormData) {
  const { db } = await requireAdmin();
  const engineerId = text(fd, "engineer");
  if (!engineerId) throw new Error("Pick an engineer.");
  const { data: eng } = check(await db.from("engineers").select("status").eq("user_id", engineerId).single());
  if (eng!.status !== "approved") throw new Error("Only engineers who passed their trial can be matched.");
  const now = new Date().toISOString();
  check(await db.from("tasks").update({
    claimed_by_user_id: engineerId, claimed_at: now, matched_at: now, status: "mounted",
    match_reason: "Matched by a Hyrde delivery lead on integration skills.",
  }).eq("id", taskId));
  done(companyId);
}

/** The delivery lead's decision. Only an approval lets the client see the work (enforced in get_task_full). */
export async function reviewMilestone(companyId: string, taskId: string, fd: FormData) {
  const { db, userId } = await requireAdmin();
  const decision = fd.get("decision") === "approved" ? "approved" : "changes_requested";
  check(await db.from("milestone_reviews").insert({ task_id: taskId, reviewer_id: userId, decision, notes: text(fd, "notes") }));
  check(await db.from("tasks").update({ status: decision === "approved" ? "approved" : "in_progress" }).eq("id", taskId));

  if (decision === "approved") {
    const { data: task } = check(await db.from("tasks").select("project_id").eq("id", taskId).single());
    const { data: open } = check(await db.from("tasks").select("id").eq("project_id", task!.project_id).neq("status", "approved"));
    if (!open?.length) {
      const { data: project } = check(await db.from("projects").select("ticket_id").eq("id", task!.project_id).single());
      if (project!.ticket_id) check(await db.from("tickets").update({ status: "delivered" }).eq("id", project!.ticket_id));
    }
  }
  done(companyId);
}

/** Payouts happen outside Stripe for now (Wise, Payoneer); this is the record. */
export async function markPaidOut(companyId: string, taskId: string, fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("milestone_pricing").update({
    paid_out_at: new Date().toISOString(), payout_reference: text(fd, "reference"),
  }).eq("task_id", taskId));
  done(companyId);
}

// ── Engineers ─────────────────────────────────────────────────────────

/** A real, paid milestone that only this engineer sees. Hyrde pays it; no client is billed. */
export async function assignTrial(userId: string, fd: FormData) {
  const { db, userId: adminId } = await requireAdmin();
  const title = text(fd, "title");
  const payout = parseDollarsToCents(fd.get("payout"));
  if (!title || payout == null) throw new Error("A trial needs a title and a payout.");
  const now = new Date().toISOString();
  const { data: task } = check(await db.from("tasks").insert({
    poster_id: adminId, title: `Trial: ${title}`, brief: text(fd, "brief") ?? title, category: "Development",
    status: "mounted", origin: "human", amount_cents: payout,
    claimed_by_user_id: userId, claimed_at: now, matched_at: now, match_reason: "Paid trial milestone.",
  }).select("id").single());
  check(await db.from("milestone_pricing").insert({ task_id: task!.id, payout_cents: payout, margin_bps: 0 }));
  check(await db.from("engineers").update({ status: "trial", trial_task_id: task!.id }).eq("user_id", userId));
  revalidatePath("/admin/engineers");
}

export async function decideEngineer(userId: string, decision: "approved" | "rejected") {
  const { db, userId: adminId } = await requireAdmin();
  check(await db.from("engineers").update({ status: decision, decided_by: adminId, decided_at: new Date().toISOString() }).eq("user_id", userId));
  revalidatePath("/admin/engineers");
}

export async function updateEngineerSkills(userId: string, fd: FormData) {
  const { db } = await requireAdmin();
  check(await db.from("engineers").update({ skills: fd.getAll("skills").map(String) }).eq("user_id", userId));
  revalidatePath("/admin/engineers");
}
