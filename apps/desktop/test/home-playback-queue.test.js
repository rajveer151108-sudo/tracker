const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const coreSource = fs.readFileSync(
  path.join(__dirname, "../src/renderer/components/core.js"),
  "utf8"
);
const homeSource = fs.readFileSync(
  path.join(__dirname, "../src/renderer/components/home.js"),
  "utf8"
);

async function routePlayback({ apiResults = [{ ok: true }], contextUri = null, nowPlayingResults = [], expect = null } = {}) {
  const calls = { api: 0, desktop: 0, nowPlaying: 0, requests: [] };
  const context = {
    document: { getElementById() {}, documentElement: {} },
    window: {
      tracker: {
        async spApi(request) { calls.api += 1; calls.requests.push(request); return apiResults.shift() || { ok: false, status: 500, error: "No mock response" }; },
        async playUri() { calls.desktop += 1; return { ok: true }; },
        async nowPlaying() {
          calls.nowPlaying += 1;
          return nowPlayingResults.shift() || { state: "playing", uri: "spotify:track:1234567890" };
        },
      },
    },
    setTimeout(callback) { return globalThis.setTimeout(callback, 0); },
    clearTimeout(timer) { globalThis.clearTimeout(timer); },
    calls,
    result: null,
  };
  await vm.runInNewContext(
    `${coreSource}\nresult = playSpotifyUri("spotify:track:1234567890", ${JSON.stringify(contextUri)}, ${JSON.stringify(expect)});`,
    context
  );
  return { calls, result: await context.result };
}

async function advanceQueue(steps, apiResults) {
  const calls = [];
  const context = {
    document: { getElementById() {}, documentElement: {} },
    window: { tracker: { async spApi(request) { calls.push(request); return apiResults?.shift() || { ok: true }; } } },
    setTimeout(callback) { callback(); return 1; },
    result: null,
  };
  vm.runInNewContext(`${coreSource}\nresult = advanceSpotifyQueue(${steps});`, context);
  return { calls, result: await context.result };
}

function queueFrom(response, expectedUri) {
  const context = { response, expectedUri, result: null };
  vm.runInNewContext(
    `${homeSource}\nresult = homeQueueFromResponse(response, expectedUri);`,
    context
  );
  return JSON.parse(JSON.stringify(context.result));
}

function spotifyTrack(id, name) {
  return {
    uri: `spotify:track:${id}`,
    name,
    artists: [{ name: "Artist" }],
    album: { name: "Album", images: [] },
  };
}

test("left-rack playback uses one focus-safe Web API command when available", async () => {
  const { calls, result } = await routePlayback();
  assert.equal(calls.api, 1);
  assert.equal(calls.desktop, 0);
  assert.equal(calls.nowPlaying, 1);
  assert.equal(result.source, "web-api");
});

test("left-rack playback wakes an available device before using desktop fallback", async () => {
  const { calls, result } = await routePlayback({ apiResults: [
    { ok: false, status: 404, error: "No active device" },
    { ok: true, data: { devices: [{ id: "mac_device_1", type: "Computer", is_restricted: false }] } },
    { ok: true },
    { ok: true },
  ] });
  assert.equal(calls.api, 4);
  assert.equal(calls.desktop, 0);
  assert.equal(result.source, "web-api-device");
  assert.equal(calls.requests[2].path, "/me/player");
  assert.match(calls.requests[3].path, /device_id=mac_device_1/);
});

test("left-rack playback retries a stale playlist item directly", async () => {
  const { calls, result } = await routePlayback({
    contextUri: "spotify:playlist:ABCDEFGHIJ",
    apiResults: [{ ok: false, status: 403, error: "Invalid context" }, { ok: true }],
  });
  assert.equal(calls.api, 2);
  assert.equal(calls.desktop, 0);
  assert.equal(result.source, "web-api-direct");
  assert.deepEqual(JSON.parse(JSON.stringify(calls.requests[1].body)), { uris: ["spotify:track:1234567890"] });
});

test("left-rack collections keep their remaining songs in Spotify's playback request", async () => {
  const collection = {
    uris: [
      "spotify:track:1234567890",
      "spotify:track:ABCDEFGHIJ",
      "spotify:track:KLMNOPQRST",
    ],
  };
  const { calls, result } = await routePlayback({ contextUri: collection });
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.requests[0].body)), collection);
});

test("left-rack playback uses the shielded desktop command when the API session is unavailable", async () => {
  const { calls, result } = await routePlayback({ apiResults: [{ ok: false, status: 401, error: "Not connected" }] });
  assert.equal(calls.api, 1);
  assert.equal(calls.desktop, 1);
  assert.equal(result.source, "desktop-shielded");
  assert.equal(result.ok, true);
});

test("an accepted Spotify command is confirmed without duplicating playback", async () => {
  const { calls, result } = await routePlayback({
    apiResults: [{ ok: true, status: 204 }],
  });
  assert.equal(calls.api, 1);
  assert.equal(calls.desktop, 0);
  assert.equal(calls.nowPlaying, 1);
  assert.equal(result.source, "web-api");
  assert.equal(result.ok, true);
});

test("an accepted command that never starts gets one native fallback", async () => {
  const stale = { state: "playing", uri: "spotify:track:OLD0000000" };
  const { calls, result } = await routePlayback({
    apiResults: [{ ok: true, status: 204 }],
    nowPlayingResults: [stale, stale, stale, stale, stale],
  });
  assert.equal(calls.api, 1);
  assert.equal(calls.nowPlaying, 5);
  assert.equal(calls.desktop, 1);
  assert.equal(result.source, "web-api-native-confirmation");
  assert.equal(result.ok, true);
});

test("a slow Spotify that starts after two seconds is not sent a second play command", async () => {
  const stale = { state: "playing", uri: "spotify:track:OLD0000000" };
  const { calls, result } = await routePlayback({
    apiResults: [{ ok: true, status: 204 }],
    nowPlayingResults: [stale, stale, stale, { state: "playing", uri: "spotify:track:1234567890" }],
  });
  assert.equal(calls.desktop, 0);
  assert.equal(result.source, "web-api");
});

test("a relinked copy of the requested song counts as the song starting", async () => {
  const relinked = { state: "playing", uri: "spotify:track:RELINK0000", title: "Nights", artist: "Frank Ocean" };
  const { calls, result } = await routePlayback({
    apiResults: [{ ok: true, status: 204 }],
    nowPlayingResults: [relinked],
    expect: { title: "Nights", artist: "Frank Ocean" },
  });
  assert.equal(calls.desktop, 0);
  assert.equal(result.source, "web-api");
});

test("a different song with the same title by another artist is not mistaken for it", async () => {
  const other = { state: "playing", uri: "spotify:track:OTHER00000", title: "Nights", artist: "Someone Else" };
  const { calls } = await routePlayback({
    apiResults: [{ ok: true, status: 204 }],
    nowPlayingResults: [other, other, other, other, other],
    expect: { title: "Nights", artist: "Frank Ocean" },
  });
  assert.equal(calls.desktop, 1);
});

test("queue selection advances the live Spotify queue instead of replacing its context", async () => {
  const { calls, result } = await advanceQueue(3);
  assert.equal(result.ok, true);
  assert.equal(result.advanced, 3);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((request) => request.path === "/me/player/next" && request.method === "POST"));
});

test("queue cards accept only the requested playback context and exclude the current song", () => {
  const current = spotifyTrack("CURRENT0000", "Current");
  const next = Array.from({ length: 6 }, (_, index) => spotifyTrack(`NEXT000000${index}`, `Next ${index + 1}`));
  const response = { ok: true, data: { currently_playing: current, queue: [current, ...next] } };

  assert.deepEqual(
    queueFrom(response, current.uri).map((track) => [track.title, track.queueSteps]),
    [["Next 1", 1], ["Next 2", 2], ["Next 3", 3], ["Next 4", 4], ["Next 5", 5]]
  );
  assert.equal(queueFrom(response, "spotify:track:DIFFERENT0"), null);
});
