import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// Handles the email-confirmation / magic-link redirect from Supabase:
// turns the credential in the URL into a session cookie, then forwards on.
//
// Two shapes arrive here, and they are not interchangeable:
//   ?code=          PKCE. Requires a code_verifier cookie in the SAME browser
//                   that started the flow.
//   ?token_hash=    A token verified server-side. No verifier needed.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const next = searchParams.get("next") ?? "/dashboard";
  // Account type chosen on the signup page, riding along through OAuth.
  const roleParam = searchParams.get("role");
  const role = roleParam === "client" || roleParam === "pilot" ? roleParam : null;

  if (code || tokenHash) {
    const supabase = await supabaseServer();
    const { error } = tokenHash
      ? await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: (searchParams.get("type") ?? "magiclink") as "magiclink",
        })
      : await supabase.auth.exchangeCodeForSession(code!);

    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();

      const send = (path: string) => NextResponse.redirect(`${origin}${path}`);

      const dest = next.startsWith("/") ? next : "/dashboard";
      if (!dest.startsWith("/onboarding") && user) {
        const { data: profile } = await supabase
          .from("profiles").select("mode").eq("id", user.id).maybeSingle();
        if (!profile?.mode) {
          if (role) {
            // First sign-in with a pre-picked side: persist it, skip onboarding.
            // Existing accounts keep their mode — the param never overwrites.
            await supabase.rpc("upsert_my_profile", {
              p_mode: role,
              p_display_name:
                (user.user_metadata?.display_name as string) ||
                (user.user_metadata?.full_name as string) ||
                (user.user_metadata?.name as string) ||
                user.email?.split("@")[0] || "New user",
            });
            return send(role === "pilot" && dest === "/dashboard" ? "/engineers/apply" : dest);
          }
          // No role known (e.g. OAuth from the login page) — fall back to onboarding.
          return send(`/onboarding?next=${encodeURIComponent(dest)}`);
        }
      }
      return send(dest);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
