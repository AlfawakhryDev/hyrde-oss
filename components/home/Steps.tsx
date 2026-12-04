// ── How it works: five cards, each a miniature that performs on hover ───
// Same idea as the old homepage's cards: the transcript types, the cost bar
// fills, the criteria tick, the milestone gets stamped, the hours drop.
// Pure CSS, keyboard focus plays it too.

const CSS = `
.st-card { transition: transform .35s cubic-bezier(.2,.7,.2,1), box-shadow .35s ease; outline: none; }
.st-card:is(:hover,:focus-visible) { transform: translateY(-4px); box-shadow: 0 18px 48px -18px rgba(10,10,15,.18); }
.st-type { max-width: 100%; overflow: hidden; white-space: nowrap; display: inline-block; vertical-align: bottom; }
.st-card:is(:hover,:focus-visible) .st-type { animation: st-type 1.1s steps(30) both; }
@keyframes st-type { from { max-width: 0 } to { max-width: 100% } }
.st-bar { transform: scaleX(.12); transform-origin: left; transition: transform .9s cubic-bezier(.2,.7,.2,1) .1s; }
.st-card:is(:hover,:focus-visible) .st-bar { transform: scaleX(1); }
.st-tick { opacity: .25; transition: opacity .3s ease; }
.st-card:is(:hover,:focus-visible) .st-tick { opacity: 1; }
.st-card:is(:hover,:focus-visible) .st-tick:nth-child(2) { transition-delay: .2s }
.st-card:is(:hover,:focus-visible) .st-tick:nth-child(3) { transition-delay: .4s }
.st-stamp { opacity: 0; transform: scale(.55) rotate(8deg); }
.st-card:is(:hover,:focus-visible) .st-stamp { animation: st-stamp .45s .45s cubic-bezier(.2,.9,.3,1.35) forwards; }
@keyframes st-stamp { to { opacity: 1; transform: scale(1) rotate(-3deg) } }
.st-drop { transform: scaleX(1); transform-origin: left; transition: transform .9s cubic-bezier(.2,.7,.2,1) .15s; }
.st-card:is(:hover,:focus-visible) .st-drop { transform: scaleX(.3); }
@media (prefers-reduced-motion: reduce) { .st-card * { animation: none !important; transition: none !important; } .st-stamp { opacity: 1 } }
`;

const card = "st-card rounded-[8px] border border-[#E7E4DB] bg-[#FBFAF6] p-6 min-h-[270px] flex flex-col cursor-default select-none";
const mini = "mt-auto rounded-[6px] border border-[#E7E4DB] bg-[#FFFFFF] p-3 text-[12px] text-[#3F3F46]";

function Head({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <>
      <p className="font-mono text-[12px] tracking-[0.1em] text-[#8A887E] mb-2">{n}</p>
      <h3 className="text-[17px] font-semibold text-[#232329] mb-1.5">{title}</h3>
      <p className="text-[13.5px] text-[#5B5B66] leading-relaxed mb-5">{body}</p>
    </>
  );
}

export default function Steps() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <style>{CSS}</style>

      <div tabIndex={0} className={card}>
        <Head n="01" title="Discover" body="We interview your customers, on the record, about the work your product leaves them to do by hand." />
        <div className={mini}>
          <p className="font-mono text-[10.5px] text-[#8A887E] mb-1">Ops manager, 40-unit GC</p>
          “<span className="st-type">Every draw request takes me two days.</span>”
        </div>
      </div>

      <div tabIndex={0} className={card}>
        <Head n="02" title="Quantify" body="Each problem gets hours lost per week, accounts affected, workaround tools paid for, and revenue at risk." />
        <div className={mini}>
          <div className="flex justify-between font-mono text-[11px]"><span>Revenue at risk</span><span>$410k</span></div>
          <div className="mt-2 h-[4px] rounded-full bg-[#EEEBE3] overflow-hidden"><div className="st-bar h-full bg-[#C9962E]" /></div>
        </div>
      </div>

      <div tabIndex={0} className={card}>
        <Head n="03" title="Spec" body="The biggest problems become build-ready tickets with testable acceptance criteria, ready for Linear or Jira." />
        <div className={mini}>
          {["Pulls budget lines from Procore", "Matches invoices in QuickBooks", "Exports the AIA G702 form"].map(c => (
            <p key={c} className="st-tick flex gap-2"><span className="text-emerald-600">✓</span>{c}</p>
          ))}
        </div>
      </div>

      <div tabIndex={0} className={card}>
        <Head n="04" title="Build" body="One engineer who has shipped the integration builds each milestone. A Hyrde delivery lead reviews it before you see it." />
        <div className={`${mini} relative`}>
          <p className="font-mono text-[11px] text-[#8A887E]">Milestone 2 of 3 · fixed price</p>
          <p className="mt-1">QuickBooks invoice matching</p>
          <span className="st-stamp absolute -top-2.5 right-3 rounded-[4px] border border-emerald-600/50 bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-700">Reviewed</span>
        </div>
      </div>

      <div tabIndex={0} className={card}>
        <Head n="05" title="Measure" body="We go back to the same customers and record what changed: hours saved and accounts retained." />
        <div className={mini}>
          <div className="flex justify-between font-mono text-[11px]"><span>Hours per draw request</span><span>16 → 5</span></div>
          <div className="mt-2 h-[4px] rounded-full bg-[#EEEBE3] overflow-hidden"><div className="st-drop h-full bg-[#232329]" /></div>
        </div>
      </div>

      <div className="rounded-[8px] border border-dashed border-[#D8D4C8] p-6 flex flex-col justify-center">
        <p className="text-[15px] text-[#232329] leading-relaxed">You approve every ticket and every milestone price before work starts. Nothing ships to you without a Hyrde review.</p>
      </div>
    </div>
  );
}
