// ── The hero's right side: a pain report assembling itself ──────────────
// Three findings land one by one, their cost bars fill, then the top one turns
// into a ticket and gets the delivery lead's stamp. Pure CSS; it plays once on
// load. Reduced motion shows the finished card.
// The figures are an illustration and the card says so.

const CSS = `
.pr-row { opacity: 0; transform: translateY(8px); animation: pr-in .5s cubic-bezier(.2,.7,.2,1) forwards; }
.pr-row:nth-child(1) { animation-delay: .35s } .pr-row:nth-child(2) { animation-delay: .75s } .pr-row:nth-child(3) { animation-delay: 1.15s }
@keyframes pr-in { to { opacity: 1; transform: none } }
.pr-bar { transform: scaleX(0); transform-origin: left; animation: pr-bar .9s cubic-bezier(.2,.7,.2,1) forwards; }
.pr-row:nth-child(1) .pr-bar { animation-delay: .7s } .pr-row:nth-child(2) .pr-bar { animation-delay: 1.1s } .pr-row:nth-child(3) .pr-bar { animation-delay: 1.5s }
@keyframes pr-bar { to { transform: scaleX(1) } }
.pr-ticket { opacity: 0; transform: translateY(14px); animation: pr-in .55s cubic-bezier(.2,.7,.2,1) 2.1s forwards; }
.pr-stamp { opacity: 0; transform: scale(.5) rotate(-10deg); animation: pr-stamp .45s cubic-bezier(.2,.9,.3,1.35) 2.9s forwards; }
@keyframes pr-stamp { to { opacity: 1; transform: scale(1) rotate(-4deg) } }
@media (prefers-reduced-motion: reduce) {
  .pr-row, .pr-bar, .pr-ticket, .pr-stamp { animation: none !important; opacity: 1; transform: none; }
  .pr-stamp { transform: rotate(-4deg); }
}
`;

const FINDINGS = [
  { title: "Draw requests rebuilt by hand in spreadsheets", hours: 14, accounts: 23, risk: "$410k", w: 1 },
  { title: "Job costs re-keyed from Procore into QuickBooks", hours: 9, accounts: 17, risk: "$260k", w: 0.64 },
  { title: "Receipts chased by email at month end", hours: 6, accounts: 31, risk: "$120k", w: 0.43 },
];

export default function PainReportShowcase() {
  return (
    <div className="pr-card relative rounded-[10px] border border-white/10 bg-[#17160F] p-5 md:p-6 text-white/85 shadow-[0_30px_80px_-30px_rgba(0,0,0,.7)]">
      <style>{CSS}</style>
      <div className="flex items-center justify-between mb-5">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-white/40">Pain report · example</span>
        <span className="font-mono text-[10.5px] text-white/35">12 customer interviews</span>
      </div>

      <div className="flex flex-col gap-4">
        {FINDINGS.map(f => (
          <div key={f.title} className="pr-row">
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-[13.5px] text-white/85 leading-snug">{f.title}</p>
              <span className="font-mono text-[12px] text-[#E8C37A] shrink-0">{f.risk}</span>
            </div>
            <div className="mt-2 h-[3px] rounded-full bg-white/8 overflow-hidden">
              <div className="pr-bar h-full rounded-full bg-[#E8C37A]" style={{ width: `${f.w * 100}%` }} />
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-white/40">{f.hours} h/week lost · {f.accounts} accounts</p>
          </div>
        ))}
      </div>

      <div className="pr-ticket relative mt-6 rounded-[8px] border border-white/12 bg-white/[0.04] p-4">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-white/40 mb-1.5">Ticket · 3 milestones</p>
        <p className="text-[14px] text-white">Generate draw requests from Procore budgets</p>
        <p className="mt-1 text-[12px] text-white/50">Procore · QuickBooks · fixed price per milestone</p>
        <span className="pr-stamp absolute -top-3 right-4 rounded-[4px] border border-[#8FD3A6]/60 bg-[#17160F] px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8FD3A6]">
          Reviewed by Hyrde
        </span>
      </div>
    </div>
  );
}
