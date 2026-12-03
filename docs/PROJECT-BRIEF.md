# Afterglow — project brief

Context for any Claude chat in the Afterglow project. Last updated 4 December 2026.

## Who and how
- Owner: Rajveer (GitHub `rajveer151108-sudo`), on a MacBook Air (Apple silicon). Student, learning as he builds.
- Style: casual. Wants complete working changes, not fragments, plus plain-language explanations and exact terminal commands when he has to run something. Tests ideas by running the installed app and sending screenshots or screen recordings.
- Never ask him to paste secrets into chat.

## What Afterglow is
A macOS desktop companion for the Spotify desktop app, built for expressive, customisable listening. It is meant to be used by **many people (thousands), on any Mac and eventually Windows**, straight from the GitHub code. Main parts:
- **Home** with three themes: **Arcade** (songs are game cartridges that slide into a slot), **Vinyl player** (records from crates, a screen showing song info) and **CD player** (CDs, speaker set, a CD that can be scrubbed by rotating it). Library on the right (liked songs, playlists, search), queue on the left.
- **Lyrics**: word-by-word sync where available (BetterLyrics, LyricsPlus, BiniLyrics, lrc.red, LRCLIB fallback). Many layouts (Scrolling, Lyric stack, Word stack, Flash line, Word stream, Kinetic, Morph stack, Prism roll, Phrase builder, Constellation — his favourite — Ribbon, Caption cards, Poster cutout), emoji accents placed after the word, and keyword highlights (2–4 per 10 words, no filler words, never back to back).
- **Screen-edge glow** (Steady, Rotating, Comet, Broken frame, Flow streak, Aurora, Halo, Prism, Horizon, Eclipse, Nebula) and **beat/voice reaction** from system audio. Genres "move" differently (R&B swells instead of pulsing).
- **Director mode**: automatically changes lyric style, glow and colours at musical moments (beat switches, new instruments, drops, verse pace), at line ends rather than mid-word. The user can choose which styles it may use and reset it. Settings the user changes stay locked; Director works around them.
- Backgrounds: blur, album tour (zooms on the interesting part of the cover), Spotify Canvas video, or the user's own picture.
- **Vault**: a local, private place for unreleased music (name, artist, project).
- **Tracker**: a Last.fm-style stats site (React + Supabase) embedded in the app. It records every play (desktop realtime sync plus a GitHub Actions collector) and has Last.fm and Spotify-history imports.

**Core product rule** (docs/CUSTOMIZATION.md): as much as possible should be user-controllable, with safe defaults, presets, accessibility options and a reset path.

## Where the code is
- Main repo: `~/Documents/GitHub/tracker` → GitHub `rajveer151108-sudo/tracker`.
- Working copy: `~/Documents/GitHub/tracker-afterglow`, a git worktree of that repo.
  - `codex/stable-mac-install` — the last Codex work (commit `606bc4d`, 2 Nov 2026).
  - `cleanup/tidy-and-fixes` — Claude's cleanup on top of it (4 Dec 2026), not yet merged or pushed.
  - `main` on GitHub is older (`4a935c7`) and is an ancestor of these.
- Layout: `apps/desktop` (Electron app, see its README), `apps/tracker` (React/Vite site), `supabase/` (migrations and the `spotify` Edge Function), `scripts/` (collector, backend check), `.github/workflows` (Pages deploy, collector cron).
- Build and install: `cd apps/desktop && npm run build:mac` packages `Afterglow.app` into /Applications. Checks: `npm run check && npm test` (143 tests). Tracker: `npm run typecheck` at the repo root.
- Old copies and zips were moved to `~/Desktop/_archive` (nothing deleted). `~/Documents/Glotrack` is the Codex project folder and was left alone.

## History in brief
- Oct 22–24: Tracker website (React + Supabase + GitHub Pages). The full log is in `_archive/from-Downloads/files/tracker-project-log.md`.
- Oct 25–26: first Afterglow (single-file Electron app). Split into components, merged into the tracker repo as a monorepo, word-by-word lyrics, emoji/keyword effects, seek bar, Tracker embedded, Host removed from Afterglow.
- Oct 27–28: lyric layouts, album tour, dancing lights/lyrics per genre, overheating fixes, Home themes (Arcade → Vinyl → CD), Spotify Canvas, pixel-art screen with a kitten that chases the mouse, right-click song menus, search, Tracker UI redesign.
- Oct 31–Nov 2: Director mode, beat-switch detection, new styles and glows, Vault (own files moved out of Tracker), custom backgrounds, many stability fixes (fullscreen/half-screen, lyric bounce, jumbled words, Home playback).
- Dec 4 (Claude): archived old copies. Cleanup branch: removed dead code, hid Tracker's Files section inside Afterglow, formatted the compressed Home/Vault/CSS files, bounded lyric caches, updated READMEs.

## Known open issues
- "Still that bug in full lines" (Nov 24). Probably the **Flash line** / line-by-line layouts: the line moves up and down, and sizes are inconsistent. Needs a screen recording to confirm.
- Playing from the Home left rack has sometimes stalled, played/paused/restarted, or jumped to Spotify. Playing from the queue used to reset the queue. Check whether these still happen.
- Spotify developer-mode apps allow only a small number of users. Wider release needs Spotify's extended quota or another approach.
- Windows support is planned but not built (the app relies on AppleScript and macOS audio capture).

## Roadmap ideas he asked for
- **The Listening Room**: reviews, ratings and discussion of songs, albums and artists, saved for other users (Supabase). Planned for the end.
- Friends, blends, shared playlists, a listen-later list, reviews 1–10, and profile customisation (from the original Tracker brief).
- More lyric and glow styles and Director polish. Smoother, cleaner style transitions are always a priority.
