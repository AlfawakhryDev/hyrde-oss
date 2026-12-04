"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** A submit button that says it is working; AI actions take up to a minute. */
export default function SubmitButton({ children, pending = "Working…", className }: { children: ReactNode; pending?: string; className?: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button type="submit" disabled={busy} className={`${className ?? ""} disabled:opacity-60`}>
      {busy ? pending : children}
    </button>
  );
}
