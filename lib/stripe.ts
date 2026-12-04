import { createHmac, timingSafeEqual } from "node:crypto";

// ── Stripe, through its REST API ─────────────────────────────────────
// Two calls (create a Checkout Session, verify a webhook) don't justify the
// SDK. Inert until STRIPE_SECRET_KEY is set: callers check stripeConfigured().

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;

export interface CheckoutInput {
  mode: "payment" | "subscription";
  amountCents: number;
  productName: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  customerEmail?: string;
}

/** Stripe's form encoding, flattened: { line_items: [{ price_data: {...} }] } → line_items[0][price_data][...]. */
export function formEncode(obj: unknown, prefix = "", out = new URLSearchParams()): URLSearchParams {
  if (obj == null) return out;
  if (typeof obj !== "object") { out.append(prefix, String(obj)); return out; }
  for (const [k, v] of Object.entries(obj)) formEncode(v, prefix ? `${prefix}[${k}]` : k, out);
  return out;
}

export async function createCheckout(input: CheckoutInput): Promise<{ id: string; url: string }> {
  const body = formEncode({
    mode: input.mode,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    customer_email: input.customerEmail,
    metadata: input.metadata,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: input.amountCents,
        product_data: { name: input.productName },
        recurring: input.mode === "subscription" ? { interval: "month" } : undefined,
      },
    }],
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? `Stripe returned ${res.status}`);
  return { id: json.id, url: json.url };
}

/** Checks a Stripe-Signature header: HMAC-SHA256 over "timestamp.body", within a 5 minute window. */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Date.now() / 1000): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map(p => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(nowSec - Number(t)) > 300) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex"));
  return sigs.some(s => { const b = Buffer.from(s); return b.length === expected.length && timingSafeEqual(b, expected); });
}
