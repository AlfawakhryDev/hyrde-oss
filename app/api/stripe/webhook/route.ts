import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { verifyStripeSignature } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// Stripe tells us a Checkout Session finished. The signature is the only
// authentication; anything unsigned is refused. Updates only move a payment
// out of 'pending', so a replayed event changes nothing.
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET ?? "")) {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }
  const event = JSON.parse(raw) as { type: string; data: { object: { id: string; payment_status?: string } } };
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ error: "Not configured." }, { status: 500 });

  const session = event.data.object;
  let update: Record<string, string> | null = null;
  if (event.type === "checkout.session.completed" && session.payment_status === "paid") update = { status: "paid", paid_at: new Date().toISOString() };
  if (event.type === "checkout.session.async_payment_succeeded") update = { status: "paid", paid_at: new Date().toISOString() };
  if (event.type === "checkout.session.expired") update = { status: "expired" };

  if (update) {
    const { error } = await db.from("stripe_payments").update(update)
      .eq("checkout_session_id", session.id).eq("status", "pending");
    // A 500 makes Stripe retry, which is what we want if the write failed.
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
