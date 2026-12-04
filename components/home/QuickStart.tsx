"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestDiscovery, type QuickStartState } from "@/app/actions";

const field = "h-11 w-full rounded-[8px] border border-white/15 bg-white/[0.06] px-3.5 text-[14px] text-white placeholder:text-white/35 focus:outline-none focus:border-white/45";

/** Four fields, no account. Shown in the hero so starting is one step. */
export default function QuickStart() {
  const [state, action, pending] = useActionState<QuickStartState, FormData>(requestDiscovery, { ok: false });

  if (state.ok) {
    return (
      <div className="max-w-[480px] rounded-[10px] border border-white/12 bg-white/[0.04] p-5">
        <p className="text-[15px] text-white">Got it. We&apos;ll email you within one working day to set up the discovery call.</p>
        <p className="text-[13px] text-white/50 mt-2">Want to see your portal now? <Link href="/signup" className="underline underline-offset-4">Create an account</Link>.</p>
      </div>
    );
  }

  const v = state.values ?? {};
  return (
    // Keyed on the last attempt so defaultValue re-applies after a failed submit.
    <form key={JSON.stringify(v)} action={action} className="max-w-[480px] grid gap-2.5">
      <div className="grid sm:grid-cols-2 gap-2.5">
        <input name="name" defaultValue={v.name} required placeholder="Your name" autoComplete="name" className={field} />
        <input name="email" defaultValue={v.email} type="email" required placeholder="Work email" autoComplete="email" className={field} />
      </div>
      <input name="company" defaultValue={v.company} required placeholder="Company or website" autoComplete="organization" className={field} />
      <input name="problem" defaultValue={v.problem} placeholder="What do your customers complain about most? (optional)" className={field} />
      <input name="website_url" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state.error && <p className="text-[13px] text-[#F2A7A0]" role="alert">{state.error}</p>}
      <div className="flex flex-wrap items-center gap-4 mt-1.5">
        <button disabled={pending} className="h-11 inline-flex items-center px-6 rounded-full bg-[#F7F5F0] text-[#100F0B] text-sm font-medium hover:bg-white transition-colors disabled:opacity-60">
          {pending ? "Sending…" : "Get started"}
        </button>
        <span className="text-[12.5px] text-white/40">Takes 30 seconds. No account needed.</span>
      </div>
    </form>
  );
}
