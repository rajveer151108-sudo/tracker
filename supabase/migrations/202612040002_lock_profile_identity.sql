-- Profiles: users may rename themselves, nothing else.
--
-- The original grant let a signed-in user update every column of their own
-- profile row, including spotify_id. Setting it to someone else's Spotify id
-- could block that person's signup (spotify_id is unique) and confuse the
-- collector, which matches accounts by spotify_id. Only display_name is ever
-- edited by the app, so only display_name stays writable. Server code (the
-- Edge Function, the collector and the signup trigger) is unaffected.

revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;
