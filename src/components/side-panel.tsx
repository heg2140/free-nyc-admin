"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

// A record opened from a list slides in from the right, over the list.
// Closing (button, Esc, clicking outside, or the browser's Back) goes back
// one step in history, which is the list the record was opened from.
export function SidePanel({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.back();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [router]);

  // Move focus into the panel (and back to its top when the record changes).
  useEffect(() => {
    panelRef.current?.focus();
    panelRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => router.back()}
        className="absolute inset-0 cursor-default bg-zinc-950/30 animate-[fade-in_150ms_ease-out]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-zinc-50 shadow-2xl outline-none animate-[slide-in_200ms_ease-out] dark:bg-zinc-950"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-black/[.08] bg-white/90 px-5 py-3 backdrop-blur dark:border-white/[.1] dark:bg-zinc-950/90">
          <a
            href={pathname}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Open full page
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8a1.5 1.5 0 0 0 1.5-1.5V10" />
              <path d="M9 2h5v5M14 2 7.5 8.5" />
            </svg>
          </a>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full border border-black/[.08] px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/[.145] dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Close <span className="text-xs text-zinc-400">Esc</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
