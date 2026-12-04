const assert = require("node:assert/strict");
const test = require("node:test");

const { normaliseApiRequest, parsePlaylistEmbed } = require("../src/main/spotify-library");

const isSpotifyUri = (value) => /^spotify:(track|album|playlist|artist|episode|show):[A-Za-z0-9]{10,40}$/.test(String(value || ""));
const TRACK = "spotify:track:3OHfY25tqY28d16oZczHc8";
const PLAYLIST = "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M";

test("Spotify API proxy keeps existing read-only library routes", () => {
  assert.deepEqual(normaliseApiRequest("/me/tracks?limit=50", isSpotifyUri), {
    path: "/me/tracks?limit=50", method: "GET", body: null,
  });
  assert.deepEqual(normaliseApiRequest("/playlists/37i9dQZF1DXcBWIGoYBM5M/items?limit=100", isSpotifyUri), {
    path: "/playlists/37i9dQZF1DXcBWIGoYBM5M/items?limit=100", method: "GET", body: null,
  });
  assert.equal(normaliseApiRequest("/me/player/devices", isSpotifyUri)?.method, "GET");
});

test("Spotify API proxy allows only the required song write actions", () => {
  assert.equal(normaliseApiRequest({ path: `/me/player/queue?uri=${encodeURIComponent(TRACK)}`, method: "POST" }, isSpotifyUri)?.method, "POST");
  assert.deepEqual(normaliseApiRequest({ path: "/me/player/next", method: "POST" }, isSpotifyUri), {
    path: "/me/player/next", method: "POST", body: null,
  });
  assert.equal(normaliseApiRequest({ path: `/me/library?uris=${encodeURIComponent(TRACK)}`, method: "PUT" }, isSpotifyUri)?.method, "PUT");
  assert.deepEqual(normaliseApiRequest({ path: "/me/player/play", method: "PUT", body: { context_uri: PLAYLIST, offset: { uri: TRACK } } }, isSpotifyUri)?.body, {
    context_uri: PLAYLIST, offset: { uri: TRACK },
  });
  assert.deepEqual(normaliseApiRequest({ path: "/playlists/37i9dQZF1DXcBWIGoYBM5M/items", method: "POST", body: { uris: [TRACK] } }, isSpotifyUri)?.body, {
    uris: [TRACK],
  });
  assert.equal(normaliseApiRequest({ path: "/me/player/shuffle?state=true", method: "PUT" }, isSpotifyUri)?.method, "PUT");
  assert.deepEqual(normaliseApiRequest({ path: "/me/player", method: "PUT", body: { device_ids: ["mac_device_1"], play: false } }, isSpotifyUri)?.body, {
    device_ids: ["mac_device_1"], play: false,
  });
  assert.equal(normaliseApiRequest({ path: "/me/player/play?device_id=mac_device_1", method: "PUT", body: { uris: [TRACK] } }, isSpotifyUri)?.method, "PUT");
});

test("Spotify API proxy rejects arbitrary hosts, routes and malformed writes", () => {
  assert.equal(normaliseApiRequest("//example.com/me", isSpotifyUri), null);
  assert.equal(normaliseApiRequest("/me/following", isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player/queue?uri=https://example.com", method: "POST" }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player/next?device_id=untrusted", method: "POST" }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player/play", method: "PUT", body: { uris: [] } }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player/play?device_id=bad%20id", method: "PUT", body: { uris: [TRACK] } }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player", method: "PUT", body: { device_ids: [], play: false } }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/me/player/shuffle?state=maybe", method: "PUT" }, isSpotifyUri), null);
  assert.equal(normaliseApiRequest({ path: "/playlists/abc/items", method: "DELETE", body: { uris: [TRACK] } }, isSpotifyUri), null);
});

test("public Spotify embeds recover followed playlist songs hidden by the Web API", () => {
  const data = {
    props: { pageProps: { state: { data: { entity: {
      type: "playlist",
      id: "37i9dQZF1DXcBWIGoYBM5M",
      uri: PLAYLIST,
      title: "Followed mix",
      trackList: [
        { entityType: "track", uri: TRACK, title: "One song", subtitle: "Artist A,\u00a0Artist B", duration: 123000, isPlayable: true },
        { entityType: "episode", uri: "spotify:episode:1234567890", title: "Not a song", isPlayable: true },
      ],
    } } } } },
  };
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></html>`;
  assert.deepEqual(parsePlaylistEmbed(html, "37i9dQZF1DXcBWIGoYBM5M", isSpotifyUri), {
    id: "37i9dQZF1DXcBWIGoYBM5M",
    uri: PLAYLIST,
    title: "Followed mix",
    tracks: [{ uri: TRACK, title: "One song", artist: "Artist A, Artist B", durationMs: 123000 }],
  });
});

test("public playlist parsing rejects mismatched and malformed embeds", () => {
  const html = '<script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>';
  assert.equal(parsePlaylistEmbed(html, "37i9dQZF1DXcBWIGoYBM5M", isSpotifyUri), null);
  assert.equal(parsePlaylistEmbed(html, "bad!", isSpotifyUri), null);
});

// ---------------------------------------------------------------------------
// Login refresh: parallel requests share one refresh, and only a real
// rejection from Spotify forgets the login.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createSpotifyLibrary } = require("../src/main/spotify-library");

function libraryHarness(storedAuth) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-spotify-"));
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(`enc:${text}`),
    decryptString: (buffer) => buffer.toString("utf8").replace(/^enc:/, ""),
  };
  if (storedAuth) {
    const data = safeStorage.encryptString(JSON.stringify(storedAuth)).toString("base64");
    fs.writeFileSync(path.join(dir, "spotify-auth.json"), JSON.stringify({ encrypted: true, data }));
  }
  const library = createSpotifyLibrary({
    app: { getPath: (name) => (name === "home" ? dir : dir) },
    safeStorage,
    shell: { openExternal() {} },
    isSpotifyUri,
  });
  library.loadAuth();
  return { dir, library };
}

function withFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve().then(run).finally(() => { globalThis.fetch = original; });
}

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const EXPIRED = { access: "old", refresh: "r1", scope: "user-library-read", expiresAt: 0 };

test("parallel Spotify requests share a single token refresh", async () => {
  const { library } = libraryHarness(EXPIRED);
  let refreshes = 0;
  await withFetch(async (url) => {
    if (String(url).includes("/api/token")) {
      refreshes++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return jsonResponse(200, { access_token: "new", refresh_token: "r2", expires_in: 3600 });
    }
    return jsonResponse(200, { ok: true });
  }, async () => {
    const results = await Promise.all([library.api("/me"), library.api("/me/tracks?limit=1"), library.api("/me/player/queue"), library.api("/me/playlists")]);
    assert.equal(refreshes, 1);
    assert.ok(results.every((result) => result.ok));
    assert.equal(library.status().connected, true);
  });
});

test("an offline refresh keeps the saved Spotify login", async () => {
  const { dir, library } = libraryHarness(EXPIRED);
  await withFetch(async () => { throw new TypeError("fetch failed"); }, async () => {
    const result = await library.api("/me");
    assert.equal(result.ok, false);
    assert.equal(result.status, 0);
    assert.equal(library.status().connected, true);
    assert.ok(fs.existsSync(path.join(dir, "spotify-auth.json")));
  });
});

test("a Spotify outage keeps the login, a revoked login forgets it", async () => {
  const { library } = libraryHarness(EXPIRED);
  await withFetch(async () => jsonResponse(503, { error: "server_error" }), async () => {
    await library.api("/me");
    assert.equal(library.status().connected, true);
  });
  await withFetch(async () => jsonResponse(400, { error: "invalid_grant" }), async () => {
    const result = await library.api("/me");
    assert.equal(result.status, 401);
    assert.equal(library.status().connected, false);
  });
});
