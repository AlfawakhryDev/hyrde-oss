"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clientPriceCents, effectivePricing } from "@/lib/fde";
import { createCheckout, stripeConfigured } from "@/lib/stripe";

async function signedIn() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/portal");
  return { supabase, user };
}

// The database checks membership inside both RPCs; we only report the answer.
export async function approveTicket(ticketId: string) {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("approve_ticket", { p_ticket: ticketId });
  if (error || !data) throw new Error(error?.message ?? "This ticket can't be approved.");
  revalidatePath("/portal");
}

export async function approveMilestonePrice(taskId: string) {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("approve_milestone_price", { p_task: taskId });
  if (error || !data) throw new Error(error?.message ?? "This price can't be approved.");
  revalidatePath("/portal");
}

/** Amounts come from the database, never from the form. */
export async function pay(companyId: string, kind: "discovery" | "subscription" | "milestone", taskId?: string) {
  const { supabase, user } = await signedIn();
  const { data: member } = await supabase.rpc("is_client_member", { p_company: companyId });
  if (!member) throw new Error("You're not a member of this client.");
  if (!stripeConfigured()) throw new Error("Online payment isn't switched on yet. We'll send you an invoice.");
  const db = supabaseAdmin();
  if (!db) throw new Error("Payments aren't configured.");

  const [{ data: settings }, { data: company }] = await Promise.all([
    db.from("pricing_settings").select("*").single(),
    db.from("client_companies").select("name, discovery_sprint_cents, continuous_monthly_cents, margin_bps").eq("id", companyId).single(),
  ]);
  const prices = effectivePricing(settings!, company!);

  let amount: number;
  let name: string;
  if (kind === "discovery") {
    amount = prices.discovery_sprint_cents;
    name = "Hyrde discovery sprint";
  } else if (kind === "subscription") {
    amount = prices.continuous_monthly_cents;
    name = "Hyrde continuous discovery";
  } else {
    const { data: task } = await db.from("tasks").select("title, price_approved_at, project_id").eq("id", taskId!).single();
    const { data: project } = task ? await db.from("projects").select("ticket_id").eq("id", task.project_id).single() : { data: null };
    const { data: ticket } = project?.ticket_id ? await db.from("tickets").select("company_id").eq("id", project.ticket_id).single() : { data: null };
    if (!task || ticket?.company_id !== companyId) throw new Error("No such milestone.");
    if (!task.price_approved_at) throw new Error("Approve the price first.");
    const { data: mp } = await db.from("milestone_pricing").select("payout_cents, margin_bps").eq("task_id", taskId!).single();
    amount = clientPriceCents(mp!.payout_cents, mp!.margin_bps);
    name = `Milestone: ${task.title}`;
  }
  if (amount <= 0) throw new Error("Nothing to pay.");

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const session = await createCheckout({
    mode: kind === "subscription" ? "subscription" : "payment",
    amountCents: amount,
    productName: `${name} · ${company!.name}`,
    successUrl: `${origin}/portal?paid=1`,
    cancelUrl: `${origin}/portal`,
    metadata: { company_id: companyId, kind, task_id: taskId ?? "" },
    customerEmail: user.email,
  });
  const { error } = await db.from("stripe_payments").insert({
    company_id: companyId, kind, task_id: taskId ?? null, checkout_session_id: session.id, amount_cents: amount,
  });
  if (error) throw new Error(error.message);
  redirect(session.url);
}

/**
 * A client who signed up on their own creates their company in one step and
 * becomes its first member. Only for accounts not yet linked to a client, so
 * nobody can attach themselves to someone else's company this way.
 */
export async function setUpCompany(fd: FormData) {
  const { supabase, user } = await signedIn();
  const { data: existing } = await supabase.from("client_members").select("company_id").eq("user_id", user.id).limit(1);
  if (existing?.length) redirect("/portal");
  const name = String(fd.get("company") ?? "").trim().slice(0, 200);
  if (!name) throw new Error("Add your company name.");
  const db = supabaseAdmin();
  if (!db) throw new Error("The portal isn't configured.");

  const { data: company, error } = await db.from("client_companies")
    .insert({ name, website: String(fd.get("website") ?? "").trim().slice(0, 300) || null }).select("id").single();
  if (error) throw new Error(error.message);
  const { error: mErr } = await db.from("client_members").insert({ company_id: company.id, user_id: user.id });
  if (mErr) throw new Error(mErr.message);

  // Same inbox as the homepage form, so the founder hears about it.
  const problem = String(fd.get("problem") ?? "").trim().slice(0, 2000);
  await db.from("leads").insert({
    contact_name: (user.user_metadata?.display_name as string) || user.email!.split("@")[0],
    email: user.email!, company: name, outcome: problem || "Signed up and created a portal.",
    locale: "en", source: "portal_signup", status: "converted", // already a client; this is just the alert
  });
  revalidatePath("/portal");
}
