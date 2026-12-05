import { supabase } from "./supabase";
import type { PlayRow } from "./listening";

/** Reads every counted play time since `since`, newest first. The API caps each request at 1,000 rows. */
export async function fetchPlayTimes(since: string, until?: string): Promise<string[]> {
  const out: string[] = [];
  for (let page = 0; page < 12; page++) {
    let query = supabase.from("plays").select("played_at").eq("counted", true).gte("played_at", since);
    if (until) query = query.lt("played_at", until);
    const { data, error } = await query
      .order("played_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    const rows = (data as { played_at: string }[] | null) ?? [];
    for (const row of rows) out.push(row.played_at);
    if (rows.length < 1000) break;
  }
  return out;
}

/** Reads the plays between two moments with the fields needed to rank them. */
export async function fetchPlayRows(since: string, until: string): Promise<PlayRow[]> {
  const out: PlayRow[] = [];
  for (let page = 0; page < 12; page++) {
    const { data, error } = await supabase
      .from("plays")
      .select("track_name, artist_names, album_name, album_image")
      .eq("counted", true)
      .gte("played_at", since)
      .lt("played_at", until)
      .order("played_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    const rows = (data as PlayRow[] | null) ?? [];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}
