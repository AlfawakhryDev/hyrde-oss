import type { ReactNode } from "react";

// Plain building blocks for the delivery screens: server-rendered forms, no client JS.

export const input = "w-full h-9 px-3 rounded-lg border border-border-crisp bg-white text-[13.5px] text-on-surface";
export const textarea = "w-full px-3 py-2 rounded-lg border border-border-crisp bg-white text-[13.5px] text-on-surface";
export const button = "h-9 px-4 rounded-full bg-on-surface text-white text-[13px] font-medium hover:opacity-90 transition";
export const ghost = "h-9 px-4 rounded-full border border-border-crisp text-[13px] font-medium text-on-surface hover:bg-surface-container transition";

export function Page({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[960px] px-5 md:px-8 py-12">
      <h1 className="text-[32px] font-light tracking-[-0.03em] text-on-surface mb-2">{title}</h1>
      {sub && <div className="text-[14px] text-on-surface-variant mb-8">{sub}</div>}
      {children}
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-[17px] font-medium text-on-surface mb-3">{title}</h2>
      {children}
    </section>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-border-crisp bg-white p-4 mb-3">{children}</div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block mb-3">
      <span className="block text-[12.5px] text-on-surface-variant mb-1">{label}</span>
      {children}
    </label>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-on-surface-variant">{children}</p>;
}
