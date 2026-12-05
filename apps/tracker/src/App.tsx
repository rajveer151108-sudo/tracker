import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import ListeningRecord from "./ListeningRecord";
import { buildListening, DAYS_ON_RECORD, hourLabel, listeningPersona } from "./listening";
import { useTint } from "./useTint";
import { fetchPlayTimes } from "./playTimes";

interface Ranked { name: string; artist: string | null; image: string | null; n: number }
interface Recent { track_name: string; artist_names: string[]; album_image: string | null; played_at: string }

const SCOPES =
  "user-read-private user-read-email user-read-recently-played user-top-read user-library-read user-read-playback-state user-modify-playback-state streaming";

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
}

function TrackList({ title, items, emptyHint }: { title: string; items: Ranked[]; emptyHint: string }) {
  return (
    <section className="tracklist" aria-label={title}>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="chart-empty">{emptyHint}</p>
      ) : (
        <ol>
          {items.slice(0, 5).map((r, i) => (
            <li key={r.name + (r.artist ?? "")}>
              <span className="tl-pos">{i + 1}</span>
              {r.image ? <img src={r.image} alt="" loading="lazy" /> : <span className="tl-art-empty" aria-hidden="true" />}
              <div className="tl-name">
                <strong title={r.name}>{r.name}</strong>
                {r.artist && <span title={r.artist}>{r.artist}</span>}
              </div>
              <i className="tl-leader" aria-hidden="true" />
              <b className="tl-count">{Number(r.n).toLocaleString()}</b>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The grid holds a big tile plus rows of four, so only show counts that leave no gaps. */
function mosaicCount(n: number): number {
  return n >= 13 ? 13 : n >= 9 ? 9 : n >= 5 ? 5 : n;
}

function Mosaic({ items }: { items: Ranked[] }) {
  if (items.length === 0) return <p className="chart-empty">Your top artists will appear here.</p>;
  return (
    <ol className="mosaic">
      {items.slice(0, mosaicCount(items.length)).map((r, i) => (
        <li key={r.name} className={`tile tile-${i + 1}`} style={{ "--rank": i } as CSSProperties}>
          {r.image ? <img src={r.image} alt="" loading="lazy" /> : <span className="tile-empty" aria-hidden="true" />}
          <div className="tile-cap">
            {i === 0 && <small>Most played</small>}
            <strong title={r.name}>{r.name}</strong>
            <span>{Number(r.n).toLocaleString()} {Number(r.n) === 1 ? "play" : "plays"}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(today) - start(date)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}

function groupByDay(rows: Recent[]) {
  const groups: { label: string; rows: Recent[] }[] = [];
  for (const row of rows) {
    const label = dayLabel(row.played_at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.rows.push(row);
    else groups.push({ label, rows: [row] });
  }
  return groups;
}

/** A fixed, made-up pattern used only to decorate the signed-out page. It is never labelled as data. */
function decorativePlays(): string[] {
  const out: string[] = [];
  const now = new Date();
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let d = 0; d < DAYS_ON_RECORD; d++) {
    for (const [hour, weight] of [[8, 2], [13, 3], [18, 5], [21, 8], [23, 4]] as const) {
      const count = Math.floor(rand() * weight * 1.6);
      for (let n = 0; n < count; n++) out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, hour, Math.floor(rand() * 59)).toISOString());
    }
  }
  return out;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artists, setArtists] = useState<Ranked[]>([]);
  const [albums, setAlbums] = useState<Ranked[]>([]);
  const [songs, setSongs] = useState<Ranked[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [playCount, setPlayCount] = useState<number | null>(null);
  const [playTimes, setPlayTimes] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s?.provider_refresh_token) {
        // Hand the permission to the server; refresh tokens are never readable from public tables.
        setTimeout(async () => {
          const { error: e } = await supabase.functions.invoke("spotify", {
            body: { action: "connect", refresh_token: s.provider_refresh_token },
          });
          if (e) setError(`Could not save tracking permission: ${e.message}`);
        }, 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    const since = new Date(Date.now() - DAYS_ON_RECORD * 86400000).toISOString();
    (async () => {
      const [a, al, s, r, c, times] = await Promise.all([
        supabase.rpc("top_artists", { since, lim: 100 }),
        supabase.rpc("top_albums", { since }),
        supabase.rpc("top_songs", { since }),
        supabase
          .from("plays")
          .select("track_name, artist_names, album_image, played_at")
          .eq("counted", true)
          .order("played_at", { ascending: false })
          .limit(24),
        supabase
          .from("plays")
          .select("id", { count: "exact", head: true })
          .eq("counted", true)
          .gte("played_at", since),
        fetchPlayTimes(since).catch(() => [] as string[]),
      ]);
      const err = a.error ?? al.error ?? s.error ?? r.error ?? c.error;
      if (err) setError(err.message);
      setArtists((a.data as Ranked[] | null) ?? []);
      setAlbums((al.data as Ranked[] | null) ?? []);
      setSongs((s.data as Ranked[] | null) ?? []);
      setRecent((r.data as Recent[] | null) ?? []);
      setPlayCount(c.count ?? null);
      setPlayTimes(times);
      setLoaded(true);
    })();
  }, [session?.user.id]);

  const spotifyLogin = () =>
    supabase.auth.signInWithOAuth({
      provider: "spotify",
      options: { redirectTo: window.location.origin + window.location.pathname, scopes: SCOPES },
    });

  async function submitAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setAuthNotice(null);
    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      } else {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password });
        if (authError) throw authError;
        if (!data.session) {
          setAuthNotice("Account created. Check your email to confirm it, then sign in.");
          setAuthMode("signin");
        }
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not continue");
    } finally {
      setAuthBusy(false);
    }
  }

  const facts = useMemo(() => buildListening(playTimes), [playTimes]);
  const decorFacts = useMemo(() => buildListening(decorativePlays()), []);
  useTint(session ? (albums[0]?.image ?? artists[0]?.image ?? null) : null);

  if (!ready) return <main className="shell"><p className="muted">Loading…</p></main>;

  if (!session) {
    return (
      <main className="shell auth-shell">
        <section className="auth-story">
          <div className="auth-record" aria-hidden="true"><ListeningRecord facts={decorFacts} cover={null} decorative /></div>
          <p className="kicker">Afterglow Tracker</p>
          <h1>Your listening,<br />kept.</h1>
          <p className="lede">Every song Afterglow plays is saved to a private archive, so you can see who you have had on repeat this month, this year, or ever.</p>
          <ul className="auth-points">
            <li><b>Live from Afterglow</b><span>Plays are recorded as you listen. No setup beyond signing in.</span></li>
            <li><b>Bring your history</b><span>Import from Last.fm or your Spotify data download.</span></li>
            <li><b>Yours to keep</b><span>Export everything as a file, or delete it, whenever you like.</span></li>
          </ul>
        </section>
        <section className="auth-panel" aria-label={authMode === "signin" ? "Sign in" : "Create account"}>
          <div className="auth-tabs" role="group" aria-label="Account action">
            <button className="seg" aria-pressed={authMode === "signin"} onClick={() => setAuthMode("signin")}>Sign in</button>
            <button className="seg" aria-pressed={authMode === "signup"} onClick={() => setAuthMode("signup")}>Create account</button>
          </div>
          <h2>{authMode === "signin" ? "Welcome back" : "Start your archive"}</h2>
          <form className="auth-form" onSubmit={submitAccount}>
            <label htmlFor="auth-email">Email</label>
            <input id="auth-email" className="field" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" className="field" type="password" minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" />
            <button className="btn auth-submit" disabled={authBusy}>{authBusy ? "Working…" : authMode === "signin" ? "Sign in" : "Create account"}</button>
          </form>
          <div className="optional-login">
            <span>Optional: also record plays from your phone and other devices.</span>
            <button className="btn ghost" onClick={spotifyLogin}>Continue with Spotify</button>
          </div>
          {authNotice && <p className="note" role="status">{authNotice}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      </main>
    );
  }

  const meta = session.user.user_metadata ?? {};
  const avatar = meta.avatar_url ?? meta.picture;
  const empty = loaded && recent.length === 0 && artists.length === 0;
  const displayName = String(meta.name ?? meta.full_name ?? session.user.email ?? "Listener").split(/[ @]/)[0];
  const topTrack = songs[0];
  const coverForLabel = albums[0]?.image ?? artists[0]?.image ?? null;
  const artistCount = artists.length >= 100 ? "100+" : artists.length.toLocaleString();
  const total = loaded && playCount !== null ? playCount : null;
  const persona = listeningPersona(facts.peakHour);
  const busiest = facts.busiestDay;

  return (
    <main className="shell dashboard-shell">
      <section className="hero">
        <div className="hero-copy">
          <p className="hero-lede">Last {DAYS_ON_RECORD} days</p>
          <h1 className="hero-total">
            <span className="big-number">{total !== null ? total.toLocaleString() : "—"}</span>
            <span className="big-unit">plays</span>
          </h1>
          <p className="hero-sub">
            {!loaded ? "Loading your archive…" : (
              <>
                {persona ? <>You are {persona}: your music peaks around {hourLabel(facts.peakHour ?? 0)}. </> : null}
                {topTrack ? <>Your most played song was <b>{topTrack.name}</b>.</> : null}
              </>
            )}
          </p>
          {loaded && facts.total > 0 && (
            <dl className="facts">
              <div><dd>{facts.activeDays}<small> of {DAYS_ON_RECORD}</small></dd><dt>days with music</dt></div>
              <div><dd>{facts.longestStreak}<small> {facts.longestStreak === 1 ? "day" : "days"}</small></dd><dt>longest streak</dt></div>
              <div><dd>{artistCount}</dd><dt>artists</dt></div>
              {busiest && <div><dd>{busiest.total}<small> plays</small></dd><dt>on {busiest.date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, your busiest day</dt></div>}
            </dl>
          )}
          <div className="who">
            {avatar ? <img src={avatar} alt="" className="avatar" /> : <span className="avatar avatar-fallback" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>}
            <span className="who-name">{displayName}</span>
            <button className="text-button" onClick={() => supabase.auth.signOut()}>Sign out</button>
          </div>
        </div>
        <figure className="hero-record">
          <ListeningRecord facts={facts} cover={coverForLabel} />
          <figcaption>
            Each groove is one day, with today on the outside. Each arc is an hour, brighter when you played more.
            {coverForLabel ? " The label is your most played album." : ""}
          </figcaption>
        </figure>
      </section>

      {empty && (
        <p className="note">No plays saved yet. Play something in Afterglow and it will appear here within a minute.</p>
      )}

      <section className="onrepeat" aria-label="Most played">
        <div className="onrepeat-artists">
          <h2>Top artists</h2>
          <Mosaic items={artists} />
        </div>
        <div className="onrepeat-lists">
          <TrackList title="Top songs" items={songs} emptyHint="Your top songs will appear here." />
          <TrackList title="Top albums" items={albums} emptyHint="Your top albums will appear here." />
        </div>
      </section>

      <section className="rail" aria-label="Recently played">
        <div className="recent-head"><h2>Recently played</h2><a href="#stats" className="text-link">See full history</a></div>
        {recent.length === 0 ? <p className="chart-empty">Nothing played yet.</p> : (
          <ol className="rail-track" tabIndex={0} aria-label="Scroll sideways for older plays">
            {groupByDay(recent).flatMap((group) => [
              <li className="rail-day" key={"d-" + group.label} aria-hidden="true"><span>{group.label}</span></li>,
              ...group.rows.map((r) => (
                <li className="rail-item" key={r.played_at + r.track_name}>
                  {r.album_image ? <img src={r.album_image} alt="" loading="lazy" /> : <span className="rail-art-empty" aria-hidden="true" />}
                  <strong title={r.track_name}>{r.track_name}</strong>
                  <span>{r.artist_names.join(", ")}</span>
                  <time dateTime={r.played_at} title={new Date(r.played_at).toLocaleString()}>{dayLabel(r.played_at) === "Today" ? timeAgo(r.played_at) : new Date(r.played_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
                </li>
              )),
            ])}
          </ol>
        )}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
