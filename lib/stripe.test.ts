import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { formEncode, verifyStripeSignature } from "./stripe";

const sign = (body: string, t: number, secret: string) =>
  `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

describe("verifyStripeSignature", () => {
  const body = '{"type":"checkout.session.completed"}';
  const now = 1_800_000_000;

  it("accepts a fresh, correctly signed body", () => {
    expect(verifyStripeSignature(body, sign(body, now, "whsec_x"), "whsec_x", now)).toBe(true);
  });
  it("rejects a tampered body, a wrong secret, an old timestamp and a missing header", () => {
    expect(verifyStripeSignature(body + " ", sign(body, now, "whsec_x"), "whsec_x", now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, now, "whsec_y"), "whsec_x", now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, now - 301, "whsec_x"), "whsec_x", now)).toBe(false);
    expect(verifyStripeSignature(body, null, "whsec_x", now)).toBe(false);
  });
});

describe("formEncode", () => {
  it("flattens nested objects and arrays the way Stripe expects, skipping undefined", () => {
    const p = formEncode({ mode: "payment", customer_email: undefined, line_items: [{ price_data: { unit_amount: 5000 } }] });
    expect(p.toString()).toBe("mode=payment&line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=5000");
  });
});
