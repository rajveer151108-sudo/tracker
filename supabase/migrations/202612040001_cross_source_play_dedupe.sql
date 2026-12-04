-- Count each listen once when Afterglow's live sync and the Spotify collector
-- both record it.
--
-- Afterglow desktop records a play with the moment the song STARTED. Spotify's
-- recently-played history (used by the GitHub collector and the spotify Edge
-- Function) stamps a play with the moment it FINISHED. The original 15-second
-- duplicate check therefore missed almost every pair, and a song heard once
-- was counted twice.
--
-- A Spotify play now matches a desktop play of the same track when Spotify's
-- timestamp lands inside that desktop listen: more than 10 seconds after it
-- started and no later than the song's length plus 15 seconds. The 10-second
-- floor keeps back-to-back repeats of one song apart (the next listen starts
-- exactly when the previous one ends).

create or replace function public.suppress_near_duplicate_play()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  match_id bigint;
begin
  if new.track_id is null then
    return new;
  end if;

  -- The same moment, from any source.
  if exists (
    select 1
    from public.plays existing
    where existing.profile_id = new.profile_id
      and existing.track_id = new.track_id
      and existing.played_at between new.played_at - interval '15 seconds'
        and new.played_at + interval '15 seconds'
  ) then
    return null;
  end if;

  if new.source = 'spotify' then
    -- Spotify's finish time falls inside a listen Afterglow already recorded.
    select existing.id into match_id
    from public.plays existing
    where existing.profile_id = new.profile_id
      and existing.track_id = new.track_id
      and existing.source = 'desktop'
      and new.played_at > existing.played_at + interval '10 seconds'
      and new.played_at <= existing.played_at
        + (coalesce(existing.duration_ms, new.duration_ms, 0)::double precision / 1000) * interval '1 second'
        + interval '15 seconds'
    order by existing.played_at desc
    limit 1;

    if match_id is not null then
      -- Keep Afterglow's row but give it Spotify's fuller details: the
      -- desktop app only sees one artist string, Spotify lists every artist.
      update public.plays
      set artist_names = case
            when cardinality(new.artist_names) > cardinality(artist_names) then new.artist_names
            else artist_names
          end,
          album_name = coalesce(album_name, new.album_name),
          album_image = coalesce(album_image, new.album_image)
      where id = match_id;
      return null;
    end if;
  elsif new.source = 'desktop' then
    -- Spotify already recorded this listen (its finish time is inside it).
    if exists (
      select 1
      from public.plays existing
      where existing.profile_id = new.profile_id
        and existing.track_id = new.track_id
        and existing.source = 'spotify'
        and existing.played_at > new.played_at + interval '10 seconds'
        and existing.played_at <= new.played_at
          + (coalesce(new.duration_ms, existing.duration_ms, 0)::double precision / 1000) * interval '1 second'
          + interval '15 seconds'
    ) then
      return null;
    end if;
  end if;

  return new;
end;
$$;

-- Same trigger as before (re-created so this migration stands on its own).
drop trigger if exists plays_suppress_near_duplicate on public.plays;
create trigger plays_suppress_near_duplicate
before insert on public.plays
for each row execute function public.suppress_near_duplicate_play();

-- Repair plays that were already double-counted. Nothing is deleted: the
-- Spotify copy is only marked as not counted (it stays in the table and in
-- the JSON export), after its fuller artist list is copied to the desktop row.
with pairs as (
  select distinct on (spotify_play.id)
    spotify_play.id as spotify_id,
    desktop_play.id as desktop_id,
    spotify_play.artist_names as spotify_artists
  from public.plays spotify_play
  join public.plays desktop_play
    on desktop_play.profile_id = spotify_play.profile_id
   and desktop_play.track_id = spotify_play.track_id
   and desktop_play.source = 'desktop'
   and desktop_play.counted
   and spotify_play.played_at > desktop_play.played_at + interval '10 seconds'
   and spotify_play.played_at <= desktop_play.played_at
     + (coalesce(desktop_play.duration_ms, spotify_play.duration_ms, 0)::double precision / 1000) * interval '1 second'
     + interval '15 seconds'
  where spotify_play.source = 'spotify'
    and spotify_play.counted
    and spotify_play.track_id is not null
  order by spotify_play.id, desktop_play.played_at desc
),
enriched as (
  update public.plays desktop_play
  set artist_names = pairs.spotify_artists
  from pairs
  where desktop_play.id = pairs.desktop_id
    and cardinality(pairs.spotify_artists) > cardinality(desktop_play.artist_names)
  returning desktop_play.id
)
update public.plays spotify_play
set counted = false
from pairs
where spotify_play.id = pairs.spotify_id;
