import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { money } from "@/lib/fde";
import { Card, Muted, Page, Section } from "@/components/fde/ui";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  applied: "Application received. We'll assign a paid trial milestone when one fits your skills.",
  trial: "Your paid trial milestone is below. Deliver it and a Hyrde delivery lead reviews it.",
  approved: "You're on the bench. Milestones matched to you appear below.",
  rejected: "We're not moving forward right now. Update your skills and we'll look again.",
};

const TASK_STATUS: Record<string, string> = {
  mounted: "To do", in_progress: "Changes requested", delivered: "In review", approved: "Approved", open: "Open", closed: "Closed",
};

// Everyone signs in here and is sent where they work: Hyrde staff to the
// delivery desk, client companies to their portal, engineers stay.
export default async function DashboardPage() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");

  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (isAdmin) redirect("/admin/clients");
  const { data: membership } = await supabase.from("client_members").select("company_id").eq("user_id", user.id).limit(1);
  if (membership?.length) redirect("/portal");

  const { data: profile } = await supabase.from("profiles").select("mode").eq("id", user.id).maybeSingle();
  if (!profile?.mode) redirect("/onboarding");
  if (profile.mode === "client") redirect("/portal");

  const { data: me } = await supabase.from("engineers").select("status, skills").eq("user_id", user.id).maybeSingle();
  if (!me) redirect("/engineers/apply");

  const { data: tasks } = await supabase.from("tasks")
    .select("id, title, status, amount_cents, matched_at")
    .eq("claimed_by_user_id", user.id).order("matched_at", { ascending: false });

  return (
    <Page title="Your work" sub={STATUS[me.status]}>
      <Muted>Skills: {me.skills.join(", ") || "none yet"} · <Link href="/engineers/apply" className="underline">Edit</Link></Muted>
      <Section title="Milestones">
        {!tasks?.length && <Muted>Nothing assigned yet.</Muted>}
        {tasks?.map(t => (
          <Card key={t.id}>
            <Link href={`/t/${t.id}`} className="flex items-center justify-between gap-4">
              <span className="text-[14px] font-medium text-on-surface">{t.title}</span>
              <span className="text-[13px] text-on-surface-variant shrink-0">{TASK_STATUS[t.status] ?? t.status} · {money(t.amount_cents)}</span>
            </Link>
          </Card>
        ))}
      </Section>
    </Page>
  );
}
