import Link from "next/link";
import BandRule from "@/components/BandRule";
import CredentialStrip from "@/components/CredentialStrip";
import MarkerUnderline from "@/components/MarkerUnderline";
import Reveal from "@/components/Reveal";
import { HyrdeMark } from "@/components/Logo";
import HeroBackdrop from "@/components/home/HeroBackdrop";
import PainReportShowcase from "@/components/home/PainReportShowcase";
import QuickStart from "@/components/home/QuickStart";
import Steps from "@/components/home/Steps";
import { money, type PricingSettings } from "@/lib/fde";

// Prices come from pricing_settings, so changing them in /admin/clients changes this page.

const INTEGRATIONS = ["Procore", "QuickBooks", "AppFolio", "Yardi", "Buildium", "Sage Intacct", "Autodesk Construction Cloud", "DocuSign", "Stripe", "Plaid", "Receipt OCR", "Salesforce"];

const FAQ = [
  { q: "What is a forward deployed engineer?", a: "An engineer who works on your customers' problems rather than your backlog. Hyrde finds those problems by talking to your customers, prices them, and ships the fixes, one reviewed milestone at a time." },
  { q: "Who is Hyrde for?", a: "US software companies that sell to real estate and construction: property management, construction management, accounting and payments products whose customers live in Procore, QuickBooks, AppFolio or Yardi." },
  { q: "How do you price the work?", a: "Discovery is a fixed fee, or a monthly subscription if you want it to continue. Building is a fixed price per milestone, and you approve each price before work starts. There is no hourly billing." },
  { q: "Who are the engineers?", a: "Engineers who have shipped the integrations your customers depend on. Each one completes a paid trial milestone before Hyrde matches them to client work, and a Hyrde delivery lead reviews every milestone they deliver." },
];

function Kicker({ n, label, dark = false }: { n: string; label: string; dark?: boolean }) {
  const tone = dark ? "text-white/45" : "text-[#8A887E]";
  const rule = dark ? "bg-white/20" : "bg-[#D8D4C8]";
  return (
    <div className="flex items-center gap-3 mb-6">
      <span className={`font-mono text-[11px] tracking-[0.12em] ${tone}`}>{n}</span>
      <span className={`h-px w-7 ${rule}`} aria-hidden="true" />
      <span className={`font-mono text-[10.5px] uppercase tracking-[0.22em] ${tone}`}>{label}</span>
    </div>
  );
}

const h2 = "font-display font-light text-ink leading-[1.05] tracking-[-0.015em] text-[clamp(32px,4.6vw,52px)]";

export default function HomePage({ prices }: { prices: PricingSettings }) {
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <div className="min-h-screen bg-paper">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      {/* ── Hero ── */}
      <section id="top" className="relative -mt-[104px] min-h-[100svh] flex items-center overflow-hidden bg-[#100F0B]">
        <HeroBackdrop />
        <div className="relative w-full mx-auto max-w-[1180px] px-5 md:px-8 pt-[120px] pb-12 md:pt-[124px]">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-16 items-center">
            <div>
              <div className="flex items-center gap-2.5 text-white/90 mb-8">
                <HyrdeMark size={22} />
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/40">For real estate and construction software</span>
              </div>
              <h1 className="font-display font-light text-[#F7F5F0] leading-[1.04] tracking-[-0.015em] text-[clamp(40px,5.4vw,70px)] max-w-[14ch]">
                Your customers&apos; problems, <em className="italic font-normal text-white">shipped</em>.
              </h1>
              <p className="text-white/55 text-[15.5px] md:text-[16.5px] max-w-[520px] leading-[1.62] mt-8">
                Hyrde talks to your customers, puts a dollar figure on what slows them down, and ships the fixes with forward deployed engineers who know Procore, QuickBooks, AppFolio and Yardi.
              </p>
              <div className="mt-8 border-t border-white/10 pt-6 max-w-[480px] flex flex-col gap-2.5">
                {["Discovery calls with your customers, done for you", "Every pain point priced in hours and revenue at risk", "Fixed-price milestones, each reviewed before you see it"].map((b, i) => (
                  <div key={b} className="flex items-baseline gap-3.5 text-[13.5px] text-white/65 leading-snug">
                    <span className="font-mono text-[11px] text-white/30 shrink-0">0{i + 1}</span>
                    <span>{b}</span>
                  </div>
                ))}
              </div>
              <div className="mt-9"><QuickStart /></div>
            </div>
            <div className="lg:pl-2"><PainReportShowcase /></div>
          </div>
        </div>
      </section>

      <CredentialStrip heading="Member of" />

      {/* ── How it works ── */}
      <section id="how" className="mx-auto max-w-[1180px] px-5 md:px-8 pt-24 md:pt-32 pb-10 scroll-mt-24">
        <Reveal>
          <Kicker n="01" label="How it works" />
          <h2 className={`${h2} max-w-[17ch] mb-14`}>From a customer&apos;s complaint to <MarkerUnderline>shipped code</MarkerUnderline>.</h2>
        </Reveal>
        <Reveal><Steps /></Reveal>
      </section>

      <BandRule />

      {/* ── Integrations ── */}
      <section className="mx-auto max-w-[1180px] px-5 md:px-8 pt-24 pb-16 grid lg:grid-cols-2 gap-14 items-center">
        <Reveal>
          <Kicker n="02" label="Engineers" />
          <h2 className={`${h2} max-w-[15ch]`}>Matched on the systems, <em className="italic font-normal">not</em> the job title.</h2>
          <p className="text-[15px] text-[#57564F] leading-[1.62] mt-6 max-w-[500px]">
            Your customers&apos; hardest problems sit between your product and the tools they already run. Hyrde matches each milestone to one engineer who has shipped that integration, and each engineer earns their place with a paid trial milestone first.
          </p>
        </Reveal>
        <Reveal>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {INTEGRATIONS.map(s => (
              <div key={s} className="rounded-[8px] border border-[#E7E4DB] bg-[#FBFAF6] px-4 py-3.5 text-[13.5px] text-[#232329] transition-transform duration-300 hover:-translate-y-0.5 hover:border-[#C9C4B6]">
                {s}
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <BandRule />

      {/* ── Pricing ── */}
      <section id="pricing" className="mx-auto max-w-[1180px] px-5 md:px-8 pt-24 pb-16 scroll-mt-24">
        <Reveal>
          <Kicker n="03" label="Pricing" />
          <h2 className={`${h2} max-w-[16ch] mb-14`}>Fixed prices. <em className="italic font-normal">No</em> hourly billing.</h2>
        </Reveal>
        <Reveal>
          <div className="grid md:grid-cols-3 gap-4">
            <Tier name="Discovery sprint" price={money(prices.discovery_sprint_cents)} unit="one-off"
              d="Interviews with your customers, a quantified pain report, and build-ready tickets for the problems worth fixing." />
            <Tier name="Continuous discovery" price={money(prices.continuous_monthly_cents)} unit="per month" featured
              d="Ongoing interviews as your product and your customers change, with the report kept current." />
            <Tier name="Build" price="Fixed" unit="price per milestone"
              d="One price per milestone that you approve before work starts. Every milestone is reviewed by Hyrde before delivery." />
          </div>
        </Reveal>
      </section>

      <BandRule />

      {/* ── FAQ ── */}
      <section className="mx-auto max-w-[1180px] px-5 md:px-8 pt-24 pb-16">
        <Reveal>
          <Kicker n="04" label="Questions" />
          <div className="grid md:grid-cols-2 gap-x-12 gap-y-10 mt-4">
            {FAQ.map(f => (
              <div key={f.q}>
                <h3 className="text-[17px] font-semibold text-[#232329]">{f.q}</h3>
                <p className="text-[14.5px] text-[#57564F] leading-[1.65] mt-2">{f.a}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ── Closing ── */}
      <section className="relative overflow-hidden bg-[#100F0B]">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8 py-24 md:py-28 grid md:grid-cols-[1.3fr_1fr] gap-12 items-end">
          <div>
            <Kicker n="05" label="Start" dark />
            <h2 className="font-display font-light text-[#F7F5F0] leading-[1.06] tracking-[-0.015em] text-[clamp(32px,4.6vw,54px)] max-w-[16ch]">
              Find out what your customers would <em className="italic font-normal">pay</em> to have fixed.
            </h2>
            <Link href="/#top" className="mt-9 h-11 inline-flex items-center px-6 rounded-full bg-[#F7F5F0] text-[#100F0B] text-sm font-medium hover:bg-white transition-colors">Get started</Link>
          </div>
          <div className="border-t border-white/10 pt-6">
            <p className="text-[14px] text-white/55 leading-relaxed">Engineer who has shipped QuickBooks, Procore, AppFolio or Yardi integrations?</p>
            <Link href="/engineers/apply" className="mt-3 inline-block text-sm font-medium text-white/80 hover:text-white underline decoration-white/25 underline-offset-[5px]">
              Apply for a paid trial milestone
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function Tier({ name, price, unit, d, featured = false }: { name: string; price: string; unit: string; d: string; featured?: boolean }) {
  return (
    <div className={`rounded-[8px] border p-7 flex flex-col transition-transform duration-300 hover:-translate-y-1 ${featured ? "border-[#232329] bg-[#FFFFFF]" : "border-[#E7E4DB] bg-[#FBFAF6]"}`}>
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8A887E]">{name}</p>
      <p className="font-display font-light text-[44px] text-[#232329] mt-4 leading-none">{price}</p>
      <p className="text-[13px] text-[#8A887E] mt-1.5">{unit}</p>
      <p className="text-[14px] text-[#57564F] leading-relaxed mt-6">{d}</p>
    </div>
  );
}
