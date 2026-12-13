import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSuperadmin } from "@/lib/auth";
import { ACTIVITY_TYPES, TIMES_OF_DAY } from "@/lib/constants";
import { BarList, Card, ColumnChart, EmptyState, Heatmap, StatTile, VoteSplit } from "@/components/charts";

export const dynamic = "force-dynamic";

const DAYS_SHOWN = 30;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAY_NAMES: Record<string, string> = {
  Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
};
const TIME_BLOCK_NAMES: Record<string, string> = {
  "12–6am": "overnight", "6am–12pm": "mornings", "12–6pm": "afternoons", "6pm–12am": "evenings",
};
const TIME_BLOCKS = ["12–6am", "6am–12pm", "12–6pm", "6pm–12am"] as const;
const TRAVEL_BUCKETS = [
  { label: "15 min or less", max: 15 },
  { label: "16–30 min", max: 30 },
  { label: "31–45 min", max: 45 },
  { label: "46–60 min", max: 60 },
  { label: "61–90 min", max: 90 },
  { label: "Over 90 min", max: Infinity },
];

type Generation = {
  created_at: string;
  activity_type: string | null;
  time_of_day: string | null;
  max_travel_minutes: number | null;
};
type Suggestion = { id: number; title: string; neighborhood: string | null };
type Vote = { suggestion_id: number; value: number };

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

function nyParts(iso: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value])
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday as (typeof WEEKDAYS)[number],
    hour: Number(parts.hour),
  };
}

function percent(part: number, whole: number) {
  return whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`;
}

function tally(values: Array<string | null>) {
  const map = new Map<string, number>();
  for (const v of values) {
    const key = v?.trim();
    if (key) map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

export default async function StatsPage() {
  const { supabase } = await requireSuperadmin();

  const [users, saves, generations, suggestions, votes] = await Promise.all([
    count(supabase, "profiles"),
    count(supabase, "saved_suggestions", "suggestion_id"),
    loadAll<Generation>(supabase, "generations", "created_at, activity_type, time_of_day, max_travel_minutes", "created_at"),
    loadAll<Suggestion>(supabase, "suggestions", "id, title, neighborhood", "id"),
    loadAll<Vote>(supabase, "votes", "suggestion_id, value", "id"),
  ]);

  // Anchor the "recent" window on the newest search, so a quiet month still shows data.
  const newest = generations.at(-1);
  const windowEnd = newest ? new Date(newest.created_at) : new Date();
  const windowStart = new Date(windowEnd);
  windowStart.setDate(windowEnd.getDate() - (DAYS_SHOWN - 1));
  windowStart.setHours(0, 0, 0, 0);

  // Searches per day, and by weekday x time of day (New York time).
  const perDay = new Map<string, number>();
  const heat = new Map<string, number>();
  for (const g of generations) {
    const { day, weekday, hour } = nyParts(g.created_at);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    const key = `${weekday}|${TIME_BLOCKS[Math.floor(hour / 6)]}`;
    heat.set(key, (heat.get(key) ?? 0) + 1);
  }
  const dayColumns = Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const date = new Date(windowStart);
    date.setDate(windowStart.getDate() + i);
    const { day } = nyParts(date.toISOString());
    return {
      key: day,
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }),
      value: perDay.get(day) ?? 0,
    };
  });
  const searchesInWindow = dayColumns.reduce((sum, d) => sum + d.value, 0);

  // --- One-line takeaways: each chart's main finding, worked out from the data ---
  const perDayAverage = (weekend: boolean) => {
    const days = dayColumns.filter((d) => {
      const weekday = nyParts(`${d.key}T12:00:00Z`).weekday;
      return (weekday === "Sat" || weekday === "Sun") === weekend;
    });
    return days.length ? days.reduce((sum, d) => sum + d.value, 0) / days.length : 0;
  };
  const weekendAvg = perDayAverage(true);
  const weekdayAvg = perDayAverage(false);
  const busiestDay = dayColumns.reduce((best, d) => (d.value > best.value ? d : best), dayColumns[0]);
  const dailyTakeaway = !searchesInWindow
    ? undefined
    : weekendAvg > weekdayAvg * 1.2
      ? `Weekends are busiest: ${weekendAvg.toFixed(1)} searches a day vs ${weekdayAvg.toFixed(1)} on weekdays.`
      : weekdayAvg > weekendAvg * 1.2
        ? `Weekdays are busiest: ${weekdayAvg.toFixed(1)} searches a day vs ${weekendAvg.toFixed(1)} on weekends.`
        : `Searches are steady all week. Busiest day: ${busiestDay.label} (${busiestDay.value}).`;

  const busiestSlot = [...heat.entries()].sort((a, b) => b[1] - a[1])[0];
  const heatTakeaway = busiestSlot
    ? (() => {
        const [weekday, block] = busiestSlot[0].split("|");
        return `Busiest time: ${WEEKDAY_NAMES[weekday]} ${TIME_BLOCK_NAMES[block]} (${busiestSlot[1]} searches).`;
      })()
    : undefined;

  // What people ask for. Known options keep their order; anything else follows.
  const byActivity = tally(generations.map((g) => g.activity_type));
  const activityRows = [...new Set([...ACTIVITY_TYPES, ...byActivity.keys()])]
    .map((label) => ({ label, value: byActivity.get(label) ?? 0 }))
    .map((r) => ({ ...r, tooltip: `${r.label}: ${r.value} searches (${percent(r.value, generations.length)})` }));

  const byTime = tally(generations.map((g) => g.time_of_day));
  const timeRows = [...new Set([...TIMES_OF_DAY, ...byTime.keys()])]
    .map((label) => ({ label, value: byTime.get(label) ?? 0 }))
    .map((r) => ({ ...r, tooltip: `${r.label}: ${r.value} searches (${percent(r.value, generations.length)})` }));

  const travel = generations.map((g) => g.max_travel_minutes).filter((m): m is number => typeof m === "number");
  const avgTravel = travel.length ? Math.round(travel.reduce((a, b) => a + b, 0) / travel.length) : null;
  const sortedTravel = [...travel].sort((a, b) => a - b);
  const medianTravel = sortedTravel.length ? sortedTravel[Math.floor(sortedTravel.length / 2)] : null;
  const travelRows = TRAVEL_BUCKETS.map((bucket, i) => {
    const min = i === 0 ? -Infinity : TRAVEL_BUCKETS[i - 1].max;
    const value = travel.filter((m) => m > min && m <= bucket.max).length;
    return { label: bucket.label, value, tooltip: `${bucket.label}: ${value} searches (${percent(value, travel.length)})` };
  });

  const neighborhoodCounts = [...tally(suggestions.map((s) => s.neighborhood)).entries()].sort((a, b) => b[1] - a[1]);
  const topNeighborhoods = neighborhoodCounts
    .slice(0, 8)
    .map(([label, value]) => ({ label, value, tooltip: `${label}: ${value} suggestions` }));

  const topOf = (rows: Array<{ label: string; value: number }>) =>
    rows.reduce((best, r) => (r.value > best.value ? r : best), rows[0]);
  const topActivity = topOf(activityRows);
  const lowActivity = activityRows.reduce((low, r) => (r.value < low.value ? r : low), activityRows[0]);
  const activityTakeaway = generations.length
    ? `${topActivity.label} is asked for most (${percent(topActivity.value, generations.length)}); ${lowActivity.label} least (${percent(lowActivity.value, generations.length)}).`
    : undefined;
  const topTime = topOf(timeRows);
  const timeTakeaway = generations.length
    ? `${topTime.label} is the most requested time (${percent(topTime.value, generations.length)} of searches).`
    : undefined;
  const within30 = travel.filter((m) => m <= 30).length;
  const travelTakeaway = travel.length
    ? `${percent(within30, travel.length)} of people want somewhere within 30 minutes.`
    : undefined;
  const top3Share = neighborhoodCounts.slice(0, 3).reduce((sum, [, v]) => sum + v, 0);
  const neighborhoodTakeaway = neighborhoodCounts.length
    ? `${neighborhoodCounts[0][0]} leads; the top 3 neighborhoods get ${percent(top3Share, suggestions.length)} of all suggestions.`
    : undefined;

  // Votes per suggestion.
  let upvotes = 0;
  let downvotes = 0;
  const tallyBySuggestion = new Map<number, { up: number; down: number }>();
  for (const v of votes) {
    const t = tallyBySuggestion.get(v.suggestion_id) ?? { up: 0, down: 0 };
    if (v.value > 0) {
      t.up++;
      upvotes++;
    } else if (v.value < 0) {
      t.down++;
      downvotes++;
    }
    tallyBySuggestion.set(v.suggestion_id, t);
  }
  const totalVotes = upvotes + downvotes;
  // Rate places, not rows: the AI suggests the same place many times.
  const titleOf = new Map(suggestions.map((s) => [s.id, s.title.trim()]));
  const byPlace = new Map<string, { title: string; up: number; down: number }>();
  for (const [id, t] of tallyBySuggestion) {
    const title = titleOf.get(id) ?? `Suggestion #${id}`;
    const place = byPlace.get(title.toLowerCase()) ?? { title, up: 0, down: 0 };
    place.up += t.up;
    place.down += t.down;
    byPlace.set(title.toLowerCase(), place);
  }
  const ranked = [...byPlace.values()].map((p) => ({ ...p, score: p.up - p.down }));
  const topRated = [...ranked].sort((a, b) => b.score - a.score || b.up - a.up).filter((r) => r.score > 0).slice(0, 5);
  const lowestRated = [...ranked]
    .sort((a, b) => b.down / (b.up + b.down) - a.down / (a.up + a.down) || b.down - a.down)
    .filter((r) => r.down > 0)
    .slice(0, 5);

  const best = topRated[0];
  const worst = lowestRated[0];
  const ratingTakeaway =
    best && worst
      ? `Best: ${best.title} (+${best.score}). Most downvoted: ${worst.title} (${percent(worst.down, worst.up + worst.down)} down).`
      : best
        ? `Best: ${best.title} (+${best.score}). No downvotes yet.`
        : undefined;

  const asOf = windowEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

  return (
    <main className="w-full px-6 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Stats</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          What people search for, what Gemini suggests, and how people react.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Users" value={users.toLocaleString()} />
        <StatTile
          label="Searches"
          value={generations.length.toLocaleString()}
          detail={avgTravel === null ? undefined : `Avg. max travel ${avgTravel} min`}
        />
        <StatTile
          label="Suggestions"
          value={suggestions.length.toLocaleString()}
          detail={`${(suggestions.length / Math.max(1, generations.length)).toFixed(1)} per search`}
        />
        <StatTile label="Votes" value={totalVotes.toLocaleString()} detail={`${percent(upvotes, totalVotes)} upvotes`} />
        <StatTile label="Saves" value={saves.toLocaleString()} detail={`${percent(saves, suggestions.length)} of suggestions`} />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Card
          title="Searches per day"
          subtitle={`${DAYS_SHOWN} days ending ${asOf} (the newest search)`}
          takeaway={dailyTakeaway}
          className="md:col-span-2"
        >
          {searchesInWindow ? <ColumnChart columns={dayColumns} /> : <EmptyState>No searches in this window.</EmptyState>}
        </Card>

        <Card title="When people search" subtitle="Weekday × time, New York time" takeaway={heatTakeaway}>
          {generations.length ? (
            <Heatmap rows={WEEKDAYS} columns={TIME_BLOCKS} values={(r, c) => heat.get(`${r}|${c}`) ?? 0} unit="searches" />
          ) : (
            <EmptyState>No searches yet.</EmptyState>
          )}
        </Card>

        <Card title="Activity types" subtitle="All searches" takeaway={activityTakeaway}>
          {generations.length ? <BarList rows={activityRows} /> : <EmptyState>No searches yet.</EmptyState>}
        </Card>

        <Card title="Time of day requested" subtitle="All searches" takeaway={timeTakeaway}>
          {generations.length ? <BarList rows={timeRows} /> : <EmptyState>No searches yet.</EmptyState>}
        </Card>

        <Card
          title="How far people will travel"
          subtitle={medianTravel === null ? "Max one-way travel time per search" : `Max one-way travel time per search · median ${medianTravel} min`}
          takeaway={travelTakeaway}
        >
          {travel.length ? <BarList rows={travelRows} /> : <EmptyState>No searches yet.</EmptyState>}
        </Card>

        <Card title="Top neighborhoods" subtitle="Across all suggestions" takeaway={neighborhoodTakeaway}>
          {topNeighborhoods.length ? <BarList rows={topNeighborhoods} /> : <EmptyState>No suggestions yet.</EmptyState>}
        </Card>

        <Card
          title="How places are rated"
          subtitle="Votes added up across every time a place was suggested"
          takeaway={ratingTakeaway}
          className="md:col-span-2 xl:col-span-2"
        >
          <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-2">
            <VoteList heading="Best rated (net score)" rows={topRated} empty="No upvoted places yet." />
            <VoteList heading="Most downvoted (share of votes)" rows={lowestRated} empty="No downvoted places yet." />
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
