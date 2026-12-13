"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/[resource]/actions";

export function DeleteButton({
  action,
  label,
  confirmText,
  buttonLabel = "Delete",
  inPanel = false,
}: {
  action: () => Promise<FormState>;
  label: string;
  // Replaces the default "Delete "<label>"? This can't be undone."
  confirmText?: string;
  buttonLabel?: string;
  // In the side panel, a successful delete closes the panel (back to the list).
  inPanel?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(confirmText ?? `Delete "${label}"? This can't be undone.`)) return;
          startTransition(async () => {
            const result = await action();
            if (result?.error) {
              setError(result.error);
              return;
            }
            if (inPanel) {
              // Refresh the list once we're back on it, so the row is gone.
              window.addEventListener("popstate", () => router.refresh(), { once: true });
              router.back();
            }
          });
        }}
        className="rounded-full border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
      >
        {pending ? "Deleting..." : buttonLabel}
      </button>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
