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
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-black/[.08] bg-white/90 px-5 py-2.5 backdrop-blur dark:border-white/[.1] dark:bg-zinc-950/90">
          <a
            href={pathname}
            className="text-xs text-zinc-500 underline underline-offset-2 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            Open full page
          </a>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full border border-black/[.08] px-3 py-1 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/[.145] dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Close <span className="text-xs text-zinc-400">Esc</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
