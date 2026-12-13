import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSuperadmin } from "@/lib/auth";
import { AttentionStrip, BarList, Card, ColumnChart, EmptyState, StatTile, VoteSplit } from "@/components/charts";

export const dynamic = "force-dynamic";

// The Stats page is built around one staff goal: every suggestion a student
// sees should be worth their trip. So it answers: is quality good, is it
// getting better, and what should I fix next?

const WEEKS_SHOWN = 6;

type Suggestion = { id: number; title: string; activity_type: string | null };
type Vote = { suggestion_id: number; value: number; created_at: string };
type Tally = { up: number; down: number };

async function count(supabase: SupabaseClient, table: string, column = "id") {
  const { count: n } = await supabase.from(table).select(column, { count: "exact", head: true });
  return n ?? 0;
}

// Every row of a table (Supabase returns at most 1000 rows per call).
async function loadAll<T>(supabase: SupabaseClient, table: string, columns: string, orderBy: string) {
  const rows: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data } = await supabase
      .from(table)
      .select(columns)
      .order(orderBy, { ascending: true })
      .range(from, from + 999);
    rows.push(...((data ?? []) as unknown as T[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function percent(part: number, whole: number) {
  return whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`;
}

function upRate(t: Tally) {
  const total = t.up + t.down;
  return total === 0 ? null : t.up / total;
}

function add(map: Map<string, Tally>, key: string, value: number) {
  const t = map.get(key) ?? { up: 0, down: 0 };
  if (value > 0) t.up++;
  else if (value < 0) t.down++;
  map.set(key, t);
}

function shortDate(date: Date) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

export default async function StatsPage() {
  const { supabase } = await requireSuperadmin();

  const weekAgo = daysAgo(7);
  const [searches, searchesThisWeek, saves, suggestions, votes, failedRuns] = await Promise.all([
    count(supabase, "generations"),
    supabase
      .from("generations")
      .select("id", { count: "exact", head: true })
      .gte("created_at", weekAgo.toISOString())
      .then(({ count: n }) => n ?? 0),
    count(supabase, "saved_suggestions", "suggestion_id"),
    loadAll<Suggestion>(supabase, "suggestions", "id, title, activity_type", "id"),
    loadAll<Vote>(supabase, "votes", "suggestion_id, value, created_at", "id"),
    supabase
      .from("prompt_chain_runs")
      .select("id", { count: "exact", head: true })
      .eq("status", "failed")
      .gte("created_at", weekAgo.toISOString())
      .then(({ count: n }) => n ?? 0),
  ]);

  const suggestionById = new Map(suggestions.map((s) => [s.id, s]));

  // Votes added up overall, per place, per activity type and per week.
  const overall: Tally = { up: 0, down: 0 };
  const byPlace = new Map<string, Tally & { title: string }>();
  const byType = new Map<string, Tally>();
  const byWeek = new Map<string, Tally>();
  const weekStarts = Array.from({ length: WEEKS_SHOWN }, (_, i) => daysAgo(7 * (WEEKS_SHOWN - i)));
  for (const v of votes) {
    if (v.value > 0) overall.up++;
    else if (v.value < 0) overall.down++;

    const s = suggestionById.get(v.suggestion_id);
    // Rate places, not rows: the AI suggests the same place many times.
    const title = s?.title.trim() ?? `Suggestion #${v.suggestion_id}`;
    const place = byPlace.get(title.toLowerCase()) ?? { title, up: 0, down: 0 };
    if (v.value > 0) place.up++;
    else if (v.value < 0) place.down++;
    byPlace.set(title.toLowerCase(), place);

    if (s?.activity_type) add(byType, s.activity_type, v.value);

    const at = new Date(v.created_at);
    const week = weekStarts.findLastIndex((start) => at >= start);
    if (week >= 0) add(byWeek, String(week), v.value);
  }
  const totalVotes = overall.up + overall.down;

  // Is quality getting better? Share of votes that are upvotes, week by week.
  const weekColumns = weekStarts.map((start, i) => {
    const t = byWeek.get(String(i)) ?? { up: 0, down: 0 };
    const rate = upRate(t);
    const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
    const label = `${shortDate(start)}–${shortDate(end)}`;
    return {
      key: String(i),
      label,
      value: rate === null ? 0 : Math.round(rate * 100),
      tooltip: rate === null ? `${label}: no votes` : `${label}: ${Math.round(rate * 100)}% upvoted (${t.up + t.down} votes)`,
    };
  });
  const thisWeekRate = upRate(byWeek.get(String(WEEKS_SHOWN - 1)) ?? { up: 0, down: 0 });
  const lastWeekTally = byWeek.get(String(WEEKS_SHOWN - 2)) ?? { up: 0, down: 0 };
  const lastWeekRate = upRate(lastWeekTally);

  // Which kinds of suggestions disappoint students? Lowest approval first.
  const typeRows = [...byType.entries()]
    .map(([label, t]) => ({ label, t, rate: upRate(t) ?? 0 }))
    .sort((a, b) => a.rate - b.rate)
    .map(({ label, t, rate }) => ({
      label,
      value: Math.round(rate * 100),
      tooltip: `${label}: ${Math.round(rate * 100)}% upvoted (${(t.up + t.down).toLocaleString()} votes)`,
    }));

  // Which places to fix, and which are working.
  const ranked = [...byPlace.values()].map((p) => ({ ...p, score: p.up - p.down }));
  const topRated = [...ranked].sort((a, b) => b.score - a.score || b.up - a.up).filter((r) => r.score > 0).slice(0, 5);
  const lowestRated = [...ranked]
    .filter((r) => r.down > 0)
    .sort((a, b) => b.down / (b.up + b.down) - a.down / (a.up + a.down) || b.down - a.down)
    .slice(0, 5);

  // --- Needs attention: only things a staff member should act on ---
  const attention: Array<{ text: string; href: string; action: string }> = [];

  const mostlyDown = ranked
    .filter((p) => p.up + p.down >= 5 && p.down / (p.up + p.down) >= 0.5)
    .sort((a, b) => b.down / (b.up + b.down) - a.down / (a.up + a.down));
  if (mostlyDown.length) {
    const worstPlace = mostlyDown[0];
    attention.push({
      text:
        mostlyDown.length === 1
          ? `${worstPlace.title} is mostly downvoted (${percent(worstPlace.down, worstPlace.up + worstPlace.down)} down).`
          : `${mostlyDown.length} places are mostly downvoted, worst: ${worstPlace.title} (${percent(worstPlace.down, worstPlace.up + worstPlace.down)} down).`,
      href: `/suggestions?q=${encodeURIComponent(worstPlace.title)}`,
      action: "Review",
    });
  }

  if (
    thisWeekRate !== null &&
    lastWeekRate !== null &&
    lastWeekTally.up + lastWeekTally.down >= 20 &&
    lastWeekRate - thisWeekRate >= 0.1
  ) {
    attention.push({
      text: `Upvote rate fell to ${Math.round(thisWeekRate * 100)}% this week, from ${Math.round(lastWeekRate * 100)}% last week.`,
      href: "/votes",
      action: "See votes",
    });
  }

  if (failedRuns > 0) {
    attention.push({
      text: `${failedRuns} prompt chain ${failedRuns === 1 ? "run" : "runs"} failed in the last 7 days.`,
      href: "/prompt-chain-runs?f_status=failed",
      action: "See failures",
    });
  }

  return (
    <main className="w-full px-6 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Stats</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Are Free NYC&apos;s suggestions worth the trip, and what should be fixed next?
        </p>
      </div>

      <AttentionStrip items={attention} />

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Upvote rate"
          value={percent(overall.up, totalVotes)}
          detail={`of ${totalVotes.toLocaleString()} votes`}
        />
        <StatTile
          label="Saves"
          value={saves.toLocaleString()}
          detail={`${percent(saves, suggestions.length)} of suggestions saved`}
        />
        <StatTile
          label="Suggestions"
          value={suggestions.length.toLocaleString()}
          detail={`${(suggestions.length / Math.max(1, searches)).toFixed(1)} per search`}
        />
        <StatTile
          label="Searches"
          value={searches.toLocaleString()}
          detail={`${searchesThisWeek.toLocaleString()} in the last 7 days`}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card
          title="Is quality improving?"
          subtitle={`Share of votes that are upvotes, by week (last ${WEEKS_SHOWN} weeks)`}
          className="lg:col-span-2"
        >
          {totalVotes ? (
            <ColumnChart columns={weekColumns} max={100} format={(v) => `${v}%`} />
          ) : (
            <EmptyState>No votes yet.</EmptyState>
          )}
        </Card>

        <Card title="Approval by activity type" subtitle="Share of votes that are upvotes, lowest first">
          {typeRows.length ? (
            <BarList rows={typeRows} max={100} format={(v) => `${v}%`} />
          ) : (
            <EmptyState>No votes yet.</EmptyState>
          )}
        </Card>

        <Card title="How places are rated" subtitle="Votes added up across every time a place was suggested" className="lg:col-span-3">
          <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
            <VoteList heading="Most downvoted (share of votes)" rows={lowestRated} empty="No downvoted places yet." />
            <VoteList heading="Best rated (net score)" rows={topRated} empty="No upvoted places yet." />
          </div>
        </Card>
      </div>
    </main>
  );
}

function VoteList({
  heading,
  rows,
  empty,
}: {
  heading: string;
  rows: Array<{ title: string; up: number; down: number }>;
  empty: string;
}) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">{heading}</p>
      {rows.length ? (
        <ul className="flex flex-col divide-y divide-black/[.06] dark:divide-white/[.08]">
          {rows.map((r) => (
            <li key={r.title} className="flex items-center justify-between gap-4 py-1.5">
              <Link
                href={`/suggestions?q=${encodeURIComponent(r.title)}`}
                className="truncate text-sm text-zinc-800 underline decoration-zinc-300 underline-offset-2 dark:text-zinc-200 dark:decoration-zinc-600"
              >
                {r.title}
              </Link>
              <VoteSplit up={r.up} down={r.down} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>{empty}</EmptyState>
      )}
    </div>
  );
}
