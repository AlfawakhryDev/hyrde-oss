import type { Metadata } from "next";
import HomePage from "@/components/home/HomePage";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: { absolute: "Hyrde — Forward deployed engineers for real estate and construction software" },
  description:
    "Hyrde interviews your customers, quantifies what their problems cost, and ships the fixes with engineers who know QuickBooks, Procore, AppFolio and Yardi.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Hyrde — Forward deployed engineers, on demand",
    description: "Discovery, quantified pain points, and milestone-priced delivery for US real estate and construction software companies.",
    url: "https://hyrde.net",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Hyrde" }],
  },
};

// Prices are admin-configurable; refresh hourly rather than on every visit.
export const revalidate = 3600;

const DEFAULTS = { discovery_sprint_cents: 300_000, continuous_monthly_cents: 200_000, margin_bps: 2000 };

export default async function Home() {
  const db = supabaseAdmin();
  const { data } = db ? await db.from("pricing_settings").select("*").single() : { data: null };
  return <HomePage prices={data ?? DEFAULTS} />;
}
