import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ticketsToCsv, ticketsToMarkdown } from "@/lib/fde";

export const dynamic = "force-dynamic";

// Tickets as Markdown (paste into any tracker) or CSV (Linear and Jira both import it).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: isAdmin } = await supabase.rpc("am_i_admin");
  if (!isAdmin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const [{ data: company }, { data: tickets, error }] = await Promise.all([
    supabase.from("client_companies").select("name").eq("id", id).single(),
    supabase.from("tickets").select("title, problem, acceptance_criteria, integrations, status")
      .eq("company_id", id).neq("status", "rejected").order("created_at"),
  ]);
  if (error || !company) return NextResponse.json({ error: error?.message ?? "No such client." }, { status: 404 });

  const csv = req.nextUrl.searchParams.get("format") === "csv";
  const slug = company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return new NextResponse(csv ? ticketsToCsv(tickets ?? []) : ticketsToMarkdown(company.name, tickets ?? []), {
    headers: {
      "content-type": csv ? "text/csv; charset=utf-8" : "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${slug}-tickets.${csv ? "csv" : "md"}"`,
    },
  });
}
