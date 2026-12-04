import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { INTEGRATION_SKILLS, money } from "@/lib/fde";
import { Card, Field, Muted, Page, Section, button, ghost, input, textarea } from "@/components/fde/ui";
import { assignTrial, decideEngineer, updateEngineerSkills } from "../clients/actions";

export const metadata: Metadata = { title: "Engineers", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ORDER = ["trial", "applied", "approved", "rejected"];

// Apply → paid trial milestone → approve or reject. Only approved engineers are matched.
export default async function EngineersPage() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/engineers");
  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (!isAdmin) redirect("/dashboard");
  const db = supabaseAdmin();
  if (!db) return <Page title="Engineers"><Muted>SUPABASE_SERVICE_ROLE_KEY is not configured.</Muted></Page>;

  const { data: engineers } = await db.from("engineers").select("*").order("created_at", { ascending: false });
  const trialIds = (engineers ?? []).map(e => e.trial_task_id).filter(Boolean) as string[];
  const { data: trials } = trialIds.length
    ? await db.from("tasks").select("id, title, status, deliverable_text, amount_cents").in("id", trialIds)
    : { data: [] as never[] };
  const trialById = Object.fromEntries((trials ?? []).map(t => [t.id, t]));
  const emails = Object.fromEntries(await Promise.all((engineers ?? []).map(async e => {
    const { data } = await db.auth.admin.getUserById(e.user_id);
    return [e.user_id, data.user?.email ?? e.user_id] as const;
  })));
  const sorted = [...(engineers ?? [])].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  return (
    <Page title="Engineers" sub={<><Link href="/admin/clients" className="underline">← Clients</Link> · Engineers apply at <code>/engineers/apply</code>.</>}>
      <Section title={`Applications and bench (${sorted.length})`}>
        {!sorted.length && <Muted>No applications yet.</Muted>}
        {sorted.map(e => {
          const trial = e.trial_task_id ? trialById[e.trial_task_id] : null;
          return (
            <Card key={e.user_id}>
              <div className="text-[13.5px] font-medium">{emails[e.user_id]} <span className="font-normal text-on-surface-variant">· {e.status}</span></div>
              {e.note && <p className="text-[13px] whitespace-pre-wrap mt-1">{e.note}</p>}

              <details className="mt-2">
                <summary className="text-[12.5px] cursor-pointer">Skills: {e.skills.join(", ") || "none"}</summary>
                <form action={updateEngineerSkills.bind(null, e.user_id)} className="mt-2">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2">
                    {INTEGRATION_SKILLS.map(s => (
                      <label key={s} className="text-[13px] flex items-center gap-1.5">
                        <input type="checkbox" name="skills" value={s} defaultChecked={e.skills.includes(s)} />{s}
                      </label>
                    ))}
                  </div>
                  <button className={ghost}>Save skills</button>
                </form>
              </details>

              {trial ? (
                <div className="mt-3 rounded-lg bg-surface-container p-3">
                  <p className="text-[13px]">{trial.title} · {trial.status} · payout {money(trial.amount_cents)}</p>
                  {trial.deliverable_text
                    ? <p className="text-[13px] whitespace-pre-wrap mt-2">{trial.deliverable_text}</p>
                    : <Muted>Nothing delivered yet.</Muted>}
                </div>
              ) : e.status === "applied" && (
                <details className="mt-3">
                  <summary className="text-[13px] font-medium cursor-pointer">Assign a paid trial milestone</summary>
                  <form action={assignTrial.bind(null, e.user_id)} className="mt-2">
                    <Field label="Title"><input name="title" required className={input} /></Field>
                    <Field label="Brief"><textarea name="brief" rows={4} className={textarea} /></Field>
                    <Field label="Payout ($)"><input name="payout" required className={`${input} max-w-[160px]`} /></Field>
                    <button className={button}>Assign trial</button>
                  </form>
                </details>
              )}

              {(e.status === "applied" || e.status === "trial") && (
                <div className="flex gap-2 mt-3">
                  <form action={decideEngineer.bind(null, e.user_id, "approved")}><button className={button}>Approve</button></form>
                  <form action={decideEngineer.bind(null, e.user_id, "rejected")}><button className={ghost}>Reject</button></form>
                </div>
              )}
            </Card>
          );
        })}
      </Section>
    </Page>
  );
}
