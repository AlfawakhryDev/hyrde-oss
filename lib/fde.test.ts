import { describe, expect, it } from "vitest";
import { clientPriceCents, effectivePricing, parseDollarsToCents, rankEngineers, ticketsToCsv, ticketsToMarkdown } from "./fde";

describe("pricing", () => {
  it("adds the margin and rounds to whole dollars", () => {
    expect(clientPriceCents(100_000, 2000)).toBe(120_000);
    expect(clientPriceCents(123_456, 2000)).toBe(148_100);
    expect(clientPriceCents(50_000, 0)).toBe(50_000);
  });

  it("keeps a design partner's $0 sprint instead of falling back", () => {
    const settings = { discovery_sprint_cents: 300_000, continuous_monthly_cents: 200_000, margin_bps: 2000 };
    const p = effectivePricing(settings, { discovery_sprint_cents: 0, continuous_monthly_cents: null, margin_bps: null });
    expect(p).toEqual({ discovery_sprint_cents: 0, continuous_monthly_cents: 200_000, margin_bps: 2000 });
  });

  it("treats an empty field as unknown, not zero", () => {
    expect(parseDollarsToCents("")).toBeNull();
    expect(parseDollarsToCents("$1,200")).toBe(120_000);
    expect(parseDollarsToCents("-5")).toBeNull();
  });
});

describe("matching", () => {
  it("only ranks approved engineers, best skill overlap first", () => {
    const ranked = rankEngineers([
      { user_id: "a", skills: ["Procore"], status: "approved" },
      { user_id: "b", skills: ["procore", "QuickBooks"], status: "approved" },
      { user_id: "c", skills: ["Procore", "QuickBooks"], status: "trial" },
    ], ["Procore", "QuickBooks"]);
    expect(ranked.map(e => [e.user_id, e.overlap])).toEqual([["b", 2], ["a", 1]]);
  });
});

describe("export", () => {
  const t = [{ title: 'Sync "draws"', problem: "Manual, slow", acceptance_criteria: "- syncs nightly", integrations: ["Procore", "QuickBooks"], status: "approved" }];

  it("quotes CSV cells that contain commas, quotes or newlines", () => {
    expect(ticketsToCsv(t)).toBe(
      'Title,Description,Labels,Status\n"Sync ""draws""","Manual, slow\n\nAcceptance criteria:\n- syncs nightly","Procore,QuickBooks",approved\n',
    );
  });

  it("writes one section per ticket in Markdown", () => {
    expect(ticketsToMarkdown("Acme", t)).toContain("## Sync \"draws\"\nStatus: approved · Integrations: Procore, QuickBooks");
  });
});
