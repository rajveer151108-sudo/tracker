// Pure helpers that turn a list of play timestamps into the shapes the Overview draws.
// Kept free of React so they are easy to reason about (and to test in isolation).

export const DAYS_ON_RECORD = 30;

export interface DayRow {
  /** Local calendar day, midnight. */
  date: Date;
  /** Plays in each local hour of that day, index 0 = 12 am. */
  hours: number[];
  total: number;
}

export interface ListeningFacts {
  days: DayRow[];
  total: number;
  activeDays: number;
  peakHour: number | null;
  busiestDay: DayRow | null;
  longestStreak: number;
  maxCell: number;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Buckets plays into local day x hour cells for the last `span` days, oldest first,
 * ending with today. Plays outside the span are ignored.
 */
export function buildListening(playedAt: string[], span = DAYS_ON_RECORD, now = new Date()): ListeningFacts {
  const today = startOfDay(now);
  const days: DayRow[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({ date, hours: new Array(24).fill(0), total: 0 });
  }
  const first = days[0].date.getTime();
  for (const iso of playedAt) {
    const t = new Date(iso);
    const ms = t.getTime();
    if (!Number.isFinite(ms) || ms < first) continue;
    const index = Math.round((startOfDay(t).getTime() - first) / 86400000);
    const row = days[index];
    if (!row) continue;
    row.hours[t.getHours()] += 1;
    row.total += 1;
  }

  const byHour = new Array(24).fill(0);
  let total = 0;
  let activeDays = 0;
  let maxCell = 0;
  let busiestDay: DayRow | null = null;
  let streak = 0;
  let longestStreak = 0;
  for (const row of days) {
    total += row.total;
    row.hours.forEach((n, h) => {
      byHour[h] += n;
      if (n > maxCell) maxCell = n;
    });
    if (row.total > 0) {
      activeDays += 1;
      streak += 1;
      longestStreak = Math.max(longestStreak, streak);
      if (!busiestDay || row.total > busiestDay.total) busiestDay = row;
    } else {
      streak = 0;
    }
  }
  const best = Math.max(...byHour);
  return {
    days,
    total,
    activeDays,
    peakHour: best > 0 ? byHour.indexOf(best) : null,
    busiestDay,
    longestStreak,
    maxCell,
  };
}

export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 am";
  if (h === 12) return "12 pm";
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

/** Describes when someone listens in a few honest words. */
export function listeningPersona(hour: number | null): string {
  if (hour === null) return "";
  if (hour >= 5 && hour < 11) return "a morning listener";
  if (hour >= 11 && hour < 17) return "an afternoon listener";
  if (hour >= 17 && hour < 22) return "an evening listener";
  return "a night owl";
}

/** Rounds a hex-ish color string pair into something safe for CSS. */
export function clampChannel(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export interface Bucket { start: Date; label: string; count: number }
export type Grain = "hour" | "day" | "week" | "month";

/** Groups plays into bars: hours for a day, days for a month, weeks for half a year, months beyond that. */
export function bucketPlays(playedAt: string[], grain: Grain, from: Date, now = new Date()): Bucket[] {
  const step = (d: Date, n: number) =>
    grain === "hour" ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + n)
    : grain === "day" ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
    : grain === "week" ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + n * 7)
    : new Date(d.getFullYear(), d.getMonth() + n, 1);
  const floor = (d: Date) =>
    grain === "hour" ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours())
    : grain === "month" ? new Date(d.getFullYear(), d.getMonth(), 1)
    : new Date(d.getFullYear(), d.getMonth(), d.getDate() - (grain === "week" ? (d.getDay() + 6) % 7 : 0));
  const label = (d: Date) =>
    grain === "hour" ? hourLabel(d.getHours())
    : grain === "month" ? d.toLocaleDateString(undefined, { month: "short", year: "numeric" })
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + (grain === "week" ? " (week)" : "");
  const buckets: Bucket[] = [];
  for (let d = floor(from); d.getTime() <= now.getTime() && buckets.length < 400; d = step(d, 1)) {
    buckets.push({ start: d, label: label(d), count: 0 });
  }
  if (!buckets.length) return buckets;
  for (const iso of playedAt) {
    const ms = new Date(iso).getTime();
    if (!Number.isFinite(ms) || ms < buckets[0].start.getTime()) continue;
    let lo = 0, hi = buckets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (buckets[mid].start.getTime() <= ms) lo = mid; else hi = mid - 1;
    }
    buckets[lo].count += 1;
  }
  return buckets;
}
