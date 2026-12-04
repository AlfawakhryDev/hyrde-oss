import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { INTEGRATION_SKILLS } from "@/lib/fde";
import { Field, Muted, Page, button, textarea } from "@/components/fde/ui";
import { applyAsEngineer } from "./actions";

export const metadata: Metadata = { title: "Apply as an engineer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS_TEXT: Record<string, string> = {
  applied: "We have your application. If it fits current work, we'll assign you a paid trial milestone.",
  trial: "Your paid trial milestone is in your dashboard.",
  approved: "You're on the bench. New milestones will appear in your dashboard.",
  rejected: "We're not moving forward right now. You can update your skills and we'll look again.",
};

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/engineers/apply");
  const { data: me } = await supabase.from("engineers").select("skills, note, status").eq("user_id", user.id).maybeSingle();
  const { sent } = await searchParams;

  return (
    <Page title="Engineer application" sub="Hyrde matches engineers to milestones by the systems they have integrated, not by job title. Every engineer starts with one paid trial milestone.">
      {me && <p className="text-[14px] mb-6">{sent ? "Saved. " : ""}{STATUS_TEXT[me.status]}</p>}
      <form action={applyAsEngineer}>
        <p className="text-[13px] font-medium mb-2">Systems you have integrated in production</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-1.5 mb-5">
          {INTEGRATION_SKILLS.map(s => (
            <label key={s} className="text-[13.5px] flex items-center gap-2">
              <input type="checkbox" name="skills" value={s} defaultChecked={me?.skills.includes(s)} />{s}
            </label>
          ))}
        </div>
        <Field label="Links to work you shipped with these systems (repos, case studies)">
          <textarea name="note" rows={5} defaultValue={me?.note ?? ""} className={textarea} />
        </Field>
        <button className={button}>{me ? "Update application" : "Apply"}</button>
      </form>
      <div className="mt-6"><Muted>Questions: abdelrahman@hyrde.net</Muted></div>
    </Page>
  );
}
