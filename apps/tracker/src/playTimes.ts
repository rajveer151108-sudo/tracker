import { supabase } from "./supabase";

/** Reads every counted play time since `since`, newest first. The API caps each request at 1,000 rows. */
export async function fetchPlayTimes(since: string): Promise<string[]> {
  const out: string[] = [];
  for (let page = 0; page < 12; page++) {
    const { data, error } = await supabase
      .from("plays")
      .select("played_at")
      .eq("counted", true)
      .gte("played_at", since)
      .order("played_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    const rows = (data as { played_at: string }[] | null) ?? [];
    for (const row of rows) out.push(row.played_at);
    if (rows.length < 1000) break;
  }
  return out;
}
