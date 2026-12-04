"use server";

import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { INTEGRATION_SKILLS } from "@/lib/fde";

export async function applyAsEngineer(fd: FormData) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/engineers/apply");
  const allowed = new Set<string>(INTEGRATION_SKILLS);
  const skills = fd.getAll("skills").map(String).filter(s => allowed.has(s));
  const { error } = await supabase.rpc("apply_as_engineer", {
    p_skills: skills,
    p_note: String(fd.get("note") ?? "").slice(0, 2000),
  });
  if (error) throw new Error(error.message);
  redirect("/engineers/apply?sent=1");
}
