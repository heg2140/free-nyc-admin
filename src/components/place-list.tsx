import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { VoteSplit } from "@/components/charts";
import { downShare, loadPlaces, type Place } from "@/lib/places";
import { getResource, permissionSummary } from "@/lib/resources";

const PAGE_SIZE = 25;

const SORTS = {
  downvoted: {
    label: "Most downvoted",
    compare: (a: Place, b: Place) =>
      downShare(b) - downShare(a) || b.down - a.down || b.lastSuggested.localeCompare(a.lastSuggested),
  },
  recent: {
    label: "Most recent",
    compare: (a: Place, b: Place) => b.lastSuggested.localeCompare(a.lastSuggested),
  },
  suggested: {
    label: "Most suggested",
    compare: (a: Place, b: Place) => b.copies.length - a.copies.length || b.lastSuggested.localeCompare(a.lastSuggested),
  },
} as const;
type SortKey = keyof typeof SORTS;

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  });
}

// The Suggestions list: one row per place, however many searches it came up in.
export async function PlaceList({
  searchParams: sp,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const { supabase } = await requireSuperadmin();
  const resource = getResource("suggestions")!;

  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const sort: SortKey = typeof sp.sort === "string" && sp.sort in SORTS ? (sp.sort as SortKey) : "downvoted";
  const page = Math.max(1, Number(sp.page) || 1);
  const generationId =
    typeof sp.f_generation_id === "string" && /^\d+$/.test(sp.f_generation_id) ? Number(sp.f_generation_id) : undefined;

  const all = await loadPlaces(supabase, generationId);
  const term = q.toLowerCase();
  const matching = (
    term
      ? all.filter((p) =>
          [p.latest.title, p.latest.description, p.latest.neighborhood, p.latest.activity_type].some((v) =>
            v?.toLowerCase().includes(term)
          )
        )
      : all
  ).sort(SORTS[sort].compare);

  const total = matching.length;
  const copies = matching.reduce((sum, p) => sum + p.copies.length, 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const href = (changes: { page?: number; sort?: SortKey }) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (generationId !== undefined) next.set("f_generation_id", String(generationId));
    const s = changes.sort ?? sort;
    if (s !== "downvoted") next.set("sort", s);
    const p = changes.page ?? 1;
    if (p > 1) next.set("page", String(p));
    const str = next.toString();
    return str ? `/suggestions?${str}` : "/suggestions";
  };

  return (
    <main className="w-full px-6 py-8">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        {resource.group} · {permissionSummary(resource)}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{resource.title}</h1>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">{resource.description}</p>

      {sp.deleted && (
        <p className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
          ✓ Deleted.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <form className="flex gap-2">
          {generationId !== undefined && <input type="hidden" name="f_generation_id" value={generationId} />}
          {sort !== "downvoted" && <input type="hidden" name="sort" value={sort} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search places..."
            className="w-64 rounded-lg border border-black/[.08] bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-800 dark:border-white/[.145] dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-200"
          />
          <button className="rounded-lg border border-black/[.08] px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/[.145] dark:text-zinc-300 dark:hover:bg-zinc-800">
            Search
          </button>
        </form>

        <div className="flex items-center gap-1 text-sm" role="group" aria-label="Sort">
          <span className="mr-1 text-zinc-500 dark:text-zinc-400">Sort:</span>
          {(Object.keys(SORTS) as SortKey[]).map((key) => (
            <Link
              key={key}
              href={href({ sort: key })}
              aria-current={key === sort ? "true" : undefined}
              className={
                key === sort
                  ? "rounded-full bg-zinc-900 px-3 py-1 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "rounded-full px-3 py-1 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }
            >
              {SORTS[key].label}
            </Link>
          ))}
        </div>

        {generationId !== undefined && (
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            From search #{generationId}
          </span>
        )}
        {(q || generationId !== undefined) && (
          <Link href="/suggestions" className="text-sm text-zinc-500 underline dark:text-zinc-400">
            Clear
          </Link>
        )}
        <span className="ml-auto text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
          {total.toLocaleString()} {total === 1 ? "place" : "places"} · {copies.toLocaleString()} suggestions
        </span>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-black/[.08] bg-white dark:border-white/[.1] dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-black/[.08] text-xs uppercase tracking-wide text-zinc-500 dark:border-white/[.1] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Place</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Activity type</th>
              <th className="px-4 py-3 font-medium">Neighborhood</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Times suggested</th>
              <th className="px-4 py-3 font-medium">Votes</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Last suggested</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
            {rows.map((p) => (
              <tr key={p.key} className="align-top hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="px-4 py-3">
                  <p className="font-medium text-zinc-900 dark:text-zinc-50">{p.latest.title}</p>
                  {p.latest.description && (
                    <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400" title={p.latest.description}>
                      {p.latest.description}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">{p.latest.activity_type ?? "—"}</td>
                <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">{p.latest.neighborhood ?? "—"}</td>
                <td className="px-4 py-3 text-zinc-700 tabular-nums dark:text-zinc-300">{p.copies.length}×</td>
                <td className="px-4 py-3">
                  <VoteSplit up={p.up} down={p.down} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-zinc-700 dark:text-zinc-300">{formatDate(p.lastSuggested)}</td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/suggestions/${p.latest.id}`}
                    className="text-sm font-medium whitespace-nowrap text-zinc-900 underline dark:text-zinc-50"
                  >
                    View / edit
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-500 dark:text-zinc-400">
                  Nothing here{q ? ` matching “${q}”` : ""}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-zinc-600 dark:text-zinc-400">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="underline">← Previous</Link> : <span />}
          <span className="tabular-nums">Page {page} of {pageCount}</span>
          {page < pageCount ? <Link href={href({ page: page + 1 })} className="underline">Next →</Link> : <span />}
        </div>
      )}
    </main>
  );
}
