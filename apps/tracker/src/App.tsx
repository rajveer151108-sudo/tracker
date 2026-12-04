import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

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

function ChartColumn({ title, items, emptyHint }: { title: string; items: Ranked[]; emptyHint: string }) {
  const max = Math.max(1, ...items.map((item) => Number(item.n) || 0));
  return (
    <section className="chart" aria-label={title}>
      <h3 className="chart-title">{title}</h3>
      {items.length === 0 ? (
        <p className="chart-empty">{emptyHint}</p>
      ) : (
        <ol className="chart-list">
          {items.slice(0, 8).map((r, i) => (
            <li key={r.name + (r.artist ?? "")} style={{ "--share": `${Math.max(6, (Number(r.n) / max) * 100)}%` } as CSSProperties}>
              <span className="chart-pos">{i + 1}</span>
              {r.image ? <img src={r.image} alt="" className="chart-art" loading="lazy" /> : <span className="chart-art chart-art-empty" aria-hidden="true" />}
              <div className="chart-meta">
                <strong title={r.name}>{r.name}</strong>
                {r.artist && <span title={r.artist}>{r.artist}</span>}
                <i className="chart-bar" aria-hidden="true" />
              </div>
              <span className="chart-plays"><b>{Number(r.n).toLocaleString()}</b> {Number(r.n) === 1 ? "play" : "plays"}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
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

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artists, setArtists] = useState<Ranked[]>([]);
  const [albums, setAlbums] = useState<Ranked[]>([]);
  const [songs, setSongs] = useState<Ranked[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [playCount, setPlayCount] = useState<number | null>(null);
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
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    (async () => {
      const [a, al, s, r, c] = await Promise.all([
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
      ]);
      const err = a.error ?? al.error ?? s.error ?? r.error ?? c.error;
      if (err) setError(err.message);
      setArtists((a.data as Ranked[] | null) ?? []);
      setAlbums((al.data as Ranked[] | null) ?? []);
      setSongs((s.data as Ranked[] | null) ?? []);
      setRecent((r.data as Recent[] | null) ?? []);
      setPlayCount(c.count ?? null);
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

  if (!ready) return <main className="shell"><p className="muted">Loading…</p></main>;

  if (!session) {
    return (
      <main className="shell auth-shell">
        <section className="auth-story">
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
  const topArtist = artists[0];
  const topTrack = songs[0];
  const artistCount = artists.length >= 100 ? "100+" : artists.length.toLocaleString();

  return (
    <main className="shell dashboard-shell">
      <header className="overview">
        <div className="overview-copy">
          <p className="kicker">Last 30 days</p>
          <h1 className="overview-total">
            <span className="big-number">{loaded && playCount !== null ? playCount.toLocaleString() : "—"}</span>
            <span className="big-unit">plays</span>
          </h1>
          <p className="overview-sub">
            {loaded ? <>{artistCount} artists{topTrack ? <> · your most played song was <b>{topTrack.name}</b></> : null}</> : "Loading your archive…"}
          </p>
          <div className="who">
            {avatar ? <img src={avatar} alt="" className="avatar" /> : <span className="avatar avatar-fallback" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>}
            <span className="who-name">{displayName}</span>
            <button className="text-button" onClick={() => supabase.auth.signOut()}>Sign out</button>
          </div>
        </div>
        <figure className="spotlight" style={topArtist?.image ? { "--spot-art": `url(${JSON.stringify(topArtist.image)})` } as CSSProperties : undefined}>
          {topArtist?.image ? <img src={topArtist.image} alt="" /> : <span className="spotlight-empty" aria-hidden="true" />}
          <figcaption>
            <span>Most played artist</span>
            <strong>{topArtist?.name ?? "Nobody yet"}</strong>
            <small>{topArtist ? `${Number(topArtist.n).toLocaleString()} plays` : "Play a few songs to fill this in"}</small>
          </figcaption>
        </figure>
      </header>

      {empty && (
        <p className="note">No plays saved yet. Play something in Afterglow and it will appear here within a minute.</p>
      )}

      <div className="charts">
        <ChartColumn title="Artists" items={artists} emptyHint="Your top artists will appear here." />
        <ChartColumn title="Albums" items={albums} emptyHint="Your top albums will appear here." />
        <ChartColumn title="Songs" items={songs} emptyHint="Your top songs will appear here." />
      </div>

      <section className="recent" aria-label="Recently played">
        <div className="recent-head"><h2>Recently played</h2><a href="#stats" className="text-link">See full history</a></div>
        {recent.length === 0 ? <p className="chart-empty">Nothing played yet.</p> : groupByDay(recent).map((group) => (
          <div className="recent-day" key={group.label}>
            <h3>{group.label}</h3>
            <ol className="recent-list">
              {group.rows.map((r) => (
                <li key={r.played_at + r.track_name}>
                  {r.album_image ? <img src={r.album_image} alt="" className="recent-art" loading="lazy" /> : <span className="recent-art" aria-hidden="true" />}
                  <div className="recent-meta"><strong>{r.track_name}</strong><span>{r.artist_names.join(", ")}</span></div>
                  <time dateTime={r.played_at} title={new Date(r.played_at).toLocaleString()}>{dayLabel(r.played_at) === "Today" ? timeAgo(r.played_at) : new Date(r.played_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
