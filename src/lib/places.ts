import type { SupabaseClient } from "@supabase/supabase-js";

// Gemini creates a new suggestion row every time it suggests a place, so the
// same place (same title) has many copies, one per search. Staff think in
// places, so the Suggestions pages group copies by title.

export type Copy = {
  id: number;
  title: string;
  description: string | null;
  neighborhood: string | null;
  activity_type: string | null;
  transit_directions: string | null;
  generation_id: number | null;
  created_at: string;
  up: number;
  down: number;
};

export type Place = {
  key: string;
  // The newest copy: its fields stand for the place, and its id is the place's link.
  latest: Copy;
  copies: Copy[]; // newest first
  up: number;
  down: number;
  firstSuggested: string;
  lastSuggested: string;
  // How many different descriptions the copies have (more than 1 = they differ).
  descriptions: number;
};

const COPY_COLUMNS =
  "id, title, description, neighborhood, activity_type, transit_directions, generation_id, created_at";

export function placeKey(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

// Every row of a query (Supabase returns at most 1000 rows per call).
async function loadAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null }>
) {
  const rows: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data } = await build(from, from + 999);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function addVotes(supabase: SupabaseClient, copies: Omit<Copy, "up" | "down">[]): Promise<Copy[]> {
  const tally = new Map<number, { up: number; down: number }>(copies.map((c) => [c.id, { up: 0, down: 0 }]));
  const ids = copies.map((c) => c.id);
  for (let i = 0; i < ids.length; i += 300) {
    const chunk = ids.slice(i, i + 300);
    const votes = await loadAll<{ suggestion_id: number; value: number }>((from, to) =>
      supabase.from("votes").select("suggestion_id, value").in("suggestion_id", chunk).order("id").range(from, to)
    );
    for (const v of votes) {
      const t = tally.get(v.suggestion_id);
      if (!t) continue;
      if (v.value > 0) t.up++;
      else if (v.value < 0) t.down++;
    }
  }
  return copies.map((c) => ({ ...c, ...tally.get(c.id)! }));
}

function group(copies: Copy[]): Place[] {
  const byKey = new Map<string, Copy[]>();
  for (const c of copies) {
    const key = placeKey(c.title);
    byKey.set(key, [...(byKey.get(key) ?? []), c]);
  }
  return [...byKey.entries()].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
    return {
      key,
      latest: sorted[0],
      copies: sorted,
      up: sorted.reduce((sum, c) => sum + c.up, 0),
      down: sorted.reduce((sum, c) => sum + c.down, 0),
      firstSuggested: sorted[sorted.length - 1].created_at,
      lastSuggested: sorted[0].created_at,
      descriptions: new Set(sorted.map((c) => (c.description ?? "").trim())).size,
    };
  });
}

// All places. With generationId, only the places that search produced (still
// counting every copy of them).
export async function loadPlaces(supabase: SupabaseClient, generationId?: number) {
  const rows = await loadAll<Omit<Copy, "up" | "down">>((from, to) =>
    supabase.from("suggestions").select(COPY_COLUMNS).order("id").range(from, to)
  );
  let places = group(await addVotes(supabase, rows));
  if (generationId !== undefined) {
    places = places.filter((p) => p.copies.some((c) => c.generation_id === generationId));
  }
  return places;
}

// The place that suggestion `id` belongs to, with all of its copies.
export async function loadPlace(supabase: SupabaseClient, id: number) {
  const { data: one } = await supabase.from("suggestions").select("title").eq("id", id).maybeSingle();
  if (!one) return null;
  const key = placeKey(one.title as string);
  // Narrow by title in the database, then match exactly here (case and spaces).
  const pattern = `%${(one.title as string).trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
  const rows = await loadAll<Omit<Copy, "up" | "down">>((from, to) =>
    supabase.from("suggestions").select(COPY_COLUMNS).ilike("title", pattern).order("id").range(from, to)
  );
  const copies = rows.filter((r) => placeKey(r.title) === key);
  return group(await addVotes(supabase, copies))[0] ?? null;
}

export function downShare(p: { up: number; down: number }) {
  const total = p.up + p.down;
  return total === 0 ? -1 : p.down / total;
}
