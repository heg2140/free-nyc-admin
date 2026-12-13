import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperadmin } from "@/lib/auth";
import { VoteSplit } from "@/components/charts";
import { DeleteButton } from "@/components/delete-button";
import { ResourceForm } from "@/components/resource-form";
import { deletePlace, updatePlace, type ViewMode } from "@/app/[resource]/actions";
import { loadPlace } from "@/lib/places";
import { getResource } from "@/lib/resources";

const COPIES_SHOWN = 25;

function formatDate(value: string, withTime = false) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: "America/New_York",
  });
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 px-5 py-3 sm:grid-cols-[10rem_1fr]">
      <dt className="text-sm text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="text-sm text-zinc-800 dark:text-zinc-200">{children}</dd>
    </div>
  );
}

// One place: every copy of a suggestion with this title, shown and edited
// together. `id` is any one copy's id.
export async function PlaceView({
  id,
  mode,
  saved,
  actionError,
}: {
  id: number;
  mode: ViewMode;
  saved?: string | string[];
  actionError?: string | string[];
}) {
  const { supabase } = await requireSuperadmin();
  const resource = getResource("suggestions")!;
  const place = await loadPlace(supabase, id);
  if (!place) notFound();

  const inPanel = mode === "panel";
  const { latest, copies } = place;
  const votes = place.up + place.down;
  const shown = copies.slice(0, COPIES_SHOWN);

  const generationIds = [...new Set(shown.map((c) => c.generation_id).filter((g): g is number => g !== null))];
  const { data: searches } = generationIds.length
    ? await supabase.from("generations").select("id, starting_point").in("id", generationIds)
    : { data: [] };
  const startingPoint = new Map((searches ?? []).map((s) => [s.id as number, s.starting_point as string]));

  const boundUpdate = updatePlace.bind(null, id, mode);
  const boundDelete = deletePlace.bind(null, id, mode);
  const copiesText = copies.length === 1 ? "1 copy" : `all ${copies.length} copies`;

  return (
    <div className={inPanel ? "px-5 pt-4 pb-8" : "w-full max-w-4xl px-6 py-8"}>
      {!inPanel && (
        <Link href="/suggestions" className="text-sm text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200">
          ← {resource.title}
        </Link>
      )}
      <p className={`${inPanel ? "" : "mt-3 "}text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400`}>
        Place · suggested {copies.length}×
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight break-words text-zinc-900 dark:text-zinc-50">{latest.title}</h1>

      {saved && (
        <p className="mt-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-200">
          ✓ Saved to {copiesText}.
        </p>
      )}
      {typeof actionError === "string" && (
        <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{actionError}</p>
      )}

      <dl className="mt-6 divide-y divide-black/[.06] rounded-2xl border border-black/[.08] bg-white dark:divide-white/[.08] dark:border-white/[.1] dark:bg-zinc-900">
        <Fact label="Votes">
          <span className="flex flex-wrap items-center gap-3">
            <VoteSplit up={place.up} down={place.down} />
            {votes > 0 && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {Math.round((place.up / votes) * 100)}% upvoted, across every copy
              </span>
            )}
          </span>
        </Fact>
        <Fact label="Activity type">{latest.activity_type ?? "—"}</Fact>
        <Fact label="Neighborhood">{latest.neighborhood ?? "—"}</Fact>
        <Fact label="Suggested">
          {copies.length}× · first {formatDate(place.firstSuggested)} · last {formatDate(place.lastSuggested)}
        </Fact>
        <Fact label="Description">
          <span className="whitespace-pre-wrap">{latest.description ?? "—"}</span>
          {place.descriptions > 1 && (
            <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
              The copies have {place.descriptions} different descriptions; this is the newest.
            </span>
          )}
        </Fact>
        <Fact label="Transit directions">
          <span className="whitespace-pre-wrap">{latest.transit_directions ?? "—"}</span>
        </Fact>
      </dl>

      {resource.can.update && resource.fields && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Edit</h2>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Saving updates {copiesText}, including what students see in Explore.
          </p>
          <ResourceForm action={boundUpdate} fields={resource.fields} options={{}} initial={latest} submitLabel="Save changes" />
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Searches that suggested it <span className="text-sm font-normal text-zinc-500">({copies.length})</span>
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-black/[.08] bg-white dark:border-white/[.1] dark:bg-zinc-900">
          <table className="w-full text-left text-sm">
            <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
              {shown.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-zinc-600 dark:text-zinc-400">{formatDate(c.created_at, true)}</td>
                  <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">
                    {c.generation_id !== null ? (
                      <Link
                        href={`/searches/${c.generation_id}`}
                        replace={inPanel}
                        className="underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900 dark:decoration-zinc-600 dark:hover:decoration-zinc-100"
                      >
                        {startingPoint.get(c.generation_id) ?? `Search #${c.generation_id}`}
                      </Link>
                    ) : (
                      "Added by hand"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <VoteSplit up={c.up} down={c.down} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {copies.length > shown.length && (
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Showing the newest {shown.length} of {copies.length}.</p>
        )}
      </section>

      {resource.can.delete && (
        <div className="mt-10 flex items-center justify-between gap-4 rounded-2xl border border-red-200 p-5 dark:border-red-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Permanently delete {copiesText} of this place{votes ? `, and their ${votes} votes` : ""}.
          </p>
          <DeleteButton
            action={boundDelete}
            label={latest.title.slice(0, 80)}
            buttonLabel={copies.length === 1 ? "Delete" : `Delete all ${copies.length}`}
            confirmText={`Delete "${latest.title.slice(0, 80)}"? This removes ${copiesText}${votes ? ` and their ${votes} votes` : ""} for everyone, and can't be undone.`}
            inPanel={inPanel}
          />
        </div>
      )}
    </div>
  );
}
