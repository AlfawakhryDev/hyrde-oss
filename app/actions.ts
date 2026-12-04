"use server";

import { supabaseAnon } from "@/lib/supabase/anon";

export interface QuickStartState { ok: boolean; error?: string; values?: Record<string, string> }

/**
 * The homepage's 30-second form. No account: it lands in `leads`, which the
 * database lets anyone insert into but only admins read, and which emails the
 * founder on insert. A trigger rejects free email domains (we sell to companies).
 */
export async function requestDiscovery(_prev: QuickStartState, fd: FormData): Promise<QuickStartState> {
  // Bots fill every field; people never see this one.
  if (String(fd.get("website_url") ?? "")) return { ok: true };

  const get = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const name = get("name", 120);
  const email = get("email", 200).toLowerCase();
  const company = get("company", 200);
  const problem = get("problem", 2000);
  // Handed back on failure so the form keeps what was typed.
  const values = { name, email, company, problem };
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !company) {
    return { ok: false, error: "Add your name, work email and company.", values };
  }

  const { error } = await supabaseAnon().from("leads").insert({
    contact_name: name,
    email,
    company,
    outcome: problem || "Wants a discovery call.",
    locale: "en",
    source: "home_quickstart",
  });
  if (error) {
    if (/BUSINESS_EMAIL_REQUIRED/.test(error.message)) return { ok: false, error: "Use your work email, not a personal one.", values };
    console.error("Quick start lead insert failed:", error.message);
    return { ok: false, error: "That didn't go through. Email abdelrahman@hyrde.net and we'll reply today.", values };
  }
  return { ok: true };
}
