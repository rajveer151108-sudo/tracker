const test = require("node:test");
const assert = require("node:assert/strict");
const { normaliseTrack, hasReachedPlayThreshold } = require("../src/main/tracker-sync");

test("normaliseTrack creates a stable Spotify play payload", () => {
  const now = Date.parse("2026-10-27T00:00:30.000Z");
  const track = normaliseTrack({
    id: "spotify:track:4PTG3Z6ehGkBFwjybzWkR8",
    title: "Test song",
    artist: "Test artist",
    album: "Test album",
    artwork: "https://example.com/cover.jpg",
    durationMs: 180000,
    positionSec: 30,
  }, now);

  assert.equal(track.trackId, "4PTG3Z6ehGkBFwjybzWkR8");
  assert.equal(track.playedAt, "2026-10-27T00:00:00.000Z");
  assert.equal(hasReachedPlayThreshold(track), true);
});

test("play threshold is half the track or 30 seconds, whichever comes first", () => {
  assert.equal(hasReachedPlayThreshold({ durationMs: 40_000, positionSec: 19.9 }), false);
  assert.equal(hasReachedPlayThreshold({ durationMs: 40_000, positionSec: 20 }), true);
  assert.equal(hasReachedPlayThreshold({ durationMs: 240_000, positionSec: 29.9 }), false);
  assert.equal(hasReachedPlayThreshold({ durationMs: 240_000, positionSec: 30 }), true);
});

test("non-track Spotify URIs cannot enter the sync queue", () => {
  assert.equal(normaliseTrack({ id: "spotify:episode:123456789012", durationMs: 1000, positionSec: 1 }), null);
  assert.equal(normaliseTrack({ id: "not-spotify", durationMs: 1000, positionSec: 1 }), null);
});

// ---------------------------------------------------------------------------
// Queue behaviour: a permanently rejected play is set aside, not retried
// forever at the front of the queue.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createTrackerSync, isPermanentUploadFailure } = require("../src/main/tracker-sync");

const SUPABASE = "https://ypbrcfbguiqygflsdgtd.supabase.co";
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (text) => Buffer.from(text),
  decryptString: (buffer) => buffer.toString("utf8"),
};

function syncHarness(queue) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-sync-"));
  const auth = { supabaseUrl: SUPABASE, apiKey: "sb_publishable_x", access: "a", refresh: "r", expiresAt: Date.now() + 3_600_000, userId: "u1" };
  fs.writeFileSync(path.join(dir, "tracker-auth.json"), JSON.stringify({ encrypted: true, data: Buffer.from(JSON.stringify(auth)).toString("base64") }));
  fs.writeFileSync(path.join(dir, "tracker-sync-queue.json"), JSON.stringify(queue));
  const sync = createTrackerSync({ app: { getPath: () => dir }, safeStorage, getWindow: () => null });
  return { dir, sync };
}

const play = (trackId) => ({ key: trackId, trackId, trackName: `Song ${trackId}`, artist: "A", album: null, image: null, durationMs: 180000, playedAt: "2026-12-01T00:00:00.000Z", userId: "u1" });
const reply = (status, body = "") => ({ ok: status >= 200 && status < 300, status, json: async () => ({}), text: async () => body });

async function withFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  try { return await run(); } finally { globalThis.fetch = original; }
}

test("permanent upload failures are classified separately from temporary ones", () => {
  for (const status of [400, 404, 409, 422]) assert.equal(isPermanentUploadFailure(status), true, String(status));
  for (const status of [0, 401, 403, 408, 429, 500, 503, undefined]) assert.equal(isPermanentUploadFailure(status), false, String(status));
});

test("a play the server rejects for good no longer blocks the queue", async () => {
  const { dir, sync } = syncHarness([play("bad"), play("good1"), play("good2")]);
  const uploaded = [];
  await withFetch(async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.p_track_id === "bad") return reply(400, '{"message":"value too long"}');
    uploaded.push(body.p_track_id);
    return reply(200);
  }, async () => {
    sync.load();
    await sync.flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.deepEqual(uploaded, ["good1", "good2"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "tracker-sync-queue.json"), "utf8")), []);
  const rejected = JSON.parse(fs.readFileSync(path.join(dir, "tracker-sync-rejected.json"), "utf8"));
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].trackId, "bad");
});

test("temporary failures keep the play queued, and a stubborn 401 does not loop", async () => {
  const { dir, sync } = syncHarness([play("one")]);
  let uploads = 0;
  await withFetch(async (url) => {
    if (String(url).includes("/auth/v1/token")) return { ok: true, status: 200, json: async () => ({ access_token: "a2", refresh_token: "r2", expires_in: 3600 }) };
    uploads++;
    return reply(401);
  }, async () => {
    sync.load();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(uploads <= 2, `uploaded ${uploads} times`);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "tracker-sync-queue.json"), "utf8")).length, 1);
});
