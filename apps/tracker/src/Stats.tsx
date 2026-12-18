import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { bucketPlays, dayValue, grainForSpan, parseDay, rankPlays } from "./listening";
import type { Bucket, Grain } from "./listening";
import { fetchPlayRows, fetchPlayTimes } from "./playTimes";
import { useTint } from "./useTint";

type Range = "today" | "7d" | "30d" | "180d" | "360d" | "all" | "custom";
type Tab = "artists" | "albums" | "songs" | "order";

interface Ranked { name: string; artist: string | null; image: string | null; n: number }
interface Recent { track_name: string; artist_names: string[]; album_image: string | null; played_at: string }

const RANGES: { id: Range; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "180d", label: "Last 180 days" },
  { id: "360d", label: "Last 360 days" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom dates" },
];

const TABS: { id: Tab; label: string; fn?: string }[] = [
  { id: "artists", label: "Top artists", fn: "top_artists" },
  { id: "albums", label: "Top albums", fn: "top_albums" },
  { id: "songs", label: "Top songs", fn: "top_songs" },
  { id: "order", label: "Streaming order" },
];

const DAY = 86400000;

function sinceFor(r: Range): Date {
  const now = new Date();
  if (r === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (r === "all") return new Date(0);
  const days = r === "7d" ? 7 : r === "30d" ? 30 : r === "180d" ? 180 : 360;
  return new Date(now.getTime() - days * DAY);
}

const GRAIN: Record<Exclude<Range, "custom">, Grain> = { today: "hour", "7d": "day", "30d": "day", "180d": "week", "360d": "week", all: "month" };

function ActivityBars({ buckets, grain }: { buckets: Bucket[]; grain: Grain }) {
  if (buckets.length < 2) return null;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const peak = buckets.reduce((best, b) => (b.count > best.count ? b : best), buckets[0]);
  const unit = grain;
  return (
    <figure className="activity" aria-label={`Plays per ${unit}`}>
      <div className="activity-bars" role="img" aria-label={`Plays per ${unit}. Busiest: ${peak.label}, ${peak.count} plays.`}>
        {buckets.map((b, i) => (
          <i key={b.start.getTime()} title={`${b.label}: ${b.count} ${b.count === 1 ? "play" : "plays"}`}
            className={b === peak && peak.count > 0 ? "is-peak" : undefined}
            style={{ height: `${Math.max(b.count ? 6 : 2, (b.count / max) * 100)}%`, "--i": Math.min(i, 60) } as React.CSSProperties} />
        ))}
      </div>
      <figcaption>
        <span>{buckets[0].label}</span>
        <span>Busiest {unit}: <b>{peak.label}</b>, {peak.count.toLocaleString()} plays</span>
        <span>{buckets[buckets.length - 1].label}</span>
      </figcaption>
    </figure>
  );
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Stats() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [range, setRange] = useState<Range>("30d");
  const [fromDay, setFromDay] = useState(() => dayValue(new Date(Date.now() - 29 * DAY)));
  const [toDay, setToDay] = useState(() => dayValue(new Date()));
  const [tab, setTab] = useState<Tab>("artists");
  const [ranked, setRanked] = useState<Ranked[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [grain, setGrain] = useState<Grain>("day");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setLoggedIn(!!data.session));
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const custom = range === "custom";
    const fromDate = custom ? parseDay(fromDay) : null;
    const toDate = custom ? parseDay(toDay) : null;
    if (custom && (!fromDate || !toDate || fromDate > toDate)) {
      setLoading(false);
      setError("Pick a start date that is on or before the end date.");
      return;
    }
    const since = (custom ? fromDate! : sinceFor(range)).toISOString();
    // The end date is inclusive: the range stops at midnight after it.
    const until = custom ? new Date(toDate!.getFullYear(), toDate!.getMonth(), toDate!.getDate() + 1).toISOString() : undefined;
    const spanDays = custom ? Math.round((toDate!.getTime() - fromDate!.getTime()) / DAY) + 1 : 0;
    const chosenGrain: Grain = custom ? grainForSpan(spanDays) : GRAIN[range as Exclude<Range, "custom">];
    setGrain(chosenGrain);
    const current = TABS.find((t) => t.id === tab)!;
    fetchPlayTimes(since, until)
      .then((times) => {
        if (cancelled) return;
        const start = range === "all" ? new Date(times[times.length - 1] ?? Date.now()) : custom ? fromDate! : sinceFor(range);
        setBuckets(bucketPlays(times, chosenGrain, start, until ? new Date(new Date(until).getTime() - 1) : new Date()));
      })
      .catch(() => { if (!cancelled) setBuckets([]); });

    (async () => {
      try {
        let countQuery = supabase
          .from("plays")
          .select("id", { count: "exact", head: true })
          .eq("counted", true)
          .gte("played_at", since);
        if (until) countQuery = countQuery.lt("played_at", until);

        if (current.fn && custom) {
          const [c, rows] = await Promise.all([countQuery, fetchPlayRows(since, until!)]);
          if (cancelled) return;
          if (c.error) throw new Error(c.error.message);
          setTotal(c.count ?? 0);
          setRanked(rankPlays(rows, tab as "artists" | "albums" | "songs"));
        } else if (current.fn) {
          const [c, r] = await Promise.all([countQuery, supabase.rpc(current.fn, { since, lim: 50 })]);
          if (cancelled) return;
          const err = c.error ?? r.error;
          if (err) throw new Error(err.message);
          setTotal(c.count ?? 0);
          setRanked((r.data as Ranked[] | null) ?? []);
        } else {
          let recentQuery = supabase
            .from("plays")
            .select("track_name, artist_names, album_image, played_at")
            .eq("counted", true)
            .gte("played_at", since);
          if (until) recentQuery = recentQuery.lt("played_at", until);
          const [c, r] = await Promise.all([countQuery, recentQuery.order("played_at", { ascending: false }).limit(100)]);
          if (cancelled) return;
          const err = c.error ?? r.error;
          if (err) throw new Error(err.message);
          setTotal(c.count ?? 0);
          setRecent((r.data as Recent[] | null) ?? []);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loggedIn, range, tab, fromDay, toDay]);

  useTint(ranked[0]?.image ?? null);

  if (loggedIn === null) return <main className="shell"><p className="muted">Loading…</p></main>;

  if (!loggedIn) {
    return (
      <main className="shell">
        <h2>Stats</h2>
        <p className="muted">Sign in on Overview first, then come back here.</p>
      </main>
    );
  }

  const max = ranked[0]?.n ?? 1;
  const fmt = (v: string) => parseDay(v)?.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) ?? "?";
  const activeRange = range === "custom" ? `${fmt(fromDay)} to ${fmt(toDay)}` : RANGES.find((item) => item.id === range)?.label ?? "Selected range";
  const activeTab = TABS.find((item) => item.id === tab)?.label ?? "Insights";

  return (
    <main className="shell insights-shell">
      <header className="page-hero compact">
        <div><p className="kicker">Insights</p><h1>Everything you have played</h1></div>
        <div className="insight-readout"><span>Showing</span><strong>{activeTab}</strong><small>{activeRange}</small></div>
      </header>

      <section className="control-deck">
        <div><span className="control-label">Period</span><div className="chips" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button key={r.id} className="chip" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
          ))}
        </div></div>
        <div><span className="control-label">Show</span><div className="chips" role="group" aria-label="Stat type">
          {TABS.map((t) => (
            <button key={t.id} className="chip" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div></div>
      </section>

      {range === "custom" && (
        <section className="date-range" aria-label="Custom date range">
          <label>From<input className="field" type="date" value={fromDay} max={toDay || undefined} onChange={(e) => e.target.value && setFromDay(e.target.value)} /></label>
          <label>To<input className="field" type="date" value={toDay} min={fromDay || undefined} max={dayValue(new Date())} onChange={(e) => e.target.value && setToDay(e.target.value)} /></label>
          <p>Both days are included.</p>
        </section>
      )}

      <section className="stats-readout">
        <div><span>Plays</span><strong>{total === null ? "—" : total.toLocaleString()}</strong></div>
        <div><span>In this list</span><strong>{tab === "order" ? recent.length : ranked.length}</strong></div>
        <div><span>Period</span><strong>{range === "custom" ? `${fmt(fromDay)} – ${fmt(toDay)}` : activeRange.replace("Last ", "")}</strong></div>
      </section>

      <ActivityBars buckets={buckets} grain={grain} />

      {loading && <div className="loading-signal"><i /><span>Loading…</span></div>}
      {error && <p className="error" role="alert">{error}</p>}

      {!loading && tab !== "order" && (
        ranked.length === 0 ? (
          <div className="empty-state large"><span>Nothing in this period</span><p>Try a longer period, or play something in Afterglow.</p></div>
        ) : (
          <ol className="list insight-list">
            {ranked.map((r, i) => (
              <li key={`${r.name}|${r.artist ?? ""}|${i}`} className="ranked" style={{ "--i": Math.min(i, 24) } as React.CSSProperties}>
                <div className="fill" style={{ width: `${(r.n / max) * 100}%` }} />
                <span className="rank">{String(i + 1).padStart(2, "0")}</span>
                <img src={r.image ?? undefined} alt="" className="cover" />
                <div className="meta">
                  <strong>{r.name}</strong>
                  {r.artist && <span>{r.artist}</span>}
                </div>
                <span className="count"><b>{Number(r.n).toLocaleString()}</b><small>plays</small></span>
              </li>
            ))}
          </ol>
        )
      )}

      {!loading && tab === "order" && (
        recent.length === 0 ? (
          <div className="empty-state large"><span>Nothing in this period</span><p>No plays were recorded in this period.</p></div>
        ) : (
          <>
            <div className="order-heading"><p>The latest 100 plays in this period, newest first.</p></div>
            <ol className="list order-list">
              {recent.map((r, i) => (
                <li key={`${r.played_at}|${r.track_name}|${i}`}>
                  <span className="activity-index">{String(i + 1).padStart(2, "0")}</span>
                  <img src={r.album_image ?? undefined} alt="" className="cover" />
                  <div className="meta">
                    <strong>{r.track_name}</strong>
                    <span>{r.artist_names.join(", ")}</span>
                  </div>
                  <time>{when(r.played_at)}</time>
                </li>
              ))}
            </ol>
          </>
        )
      )}
    </main>
  );
}
