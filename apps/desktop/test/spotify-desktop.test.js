const assert = require("node:assert/strict");
const test = require("node:test");
const childProcess = require("node:child_process");

// Replace osascript with a fake Spotify so the native fallback can be tested.
const scripts = [];
let nowPlaying = "closed";
childProcess.execFile = (_command, args, _options, callback) => {
  const script = args[1];
  scripts.push(script);
  setImmediate(() => callback(null, script.includes("player state is stopped") ? nowPlaying : "", ""));
};
const { createSpotifyDesktop } = require("../src/main/spotify-desktop");

const URI = "spotify:track:1234567890";
const win = {
  isDestroyed: () => false, isMinimized: () => false, isAlwaysOnTop: () => false,
  setAlwaysOnTop() {}, show() {}, focus() {},
};
const desktop = createSpotifyDesktop({ app: { focus() {} }, getWindow: () => win });
const state = (playerState, uri) => `${playerState}||Song||Artist||Album||200000||12||art||${uri}||50`;
const playCommands = () => scripts.filter((script) => /^tell application "Spotify" to (play|set player position)/.test(script));

test("the native fallback leaves a song that is already playing alone", async () => {
  scripts.length = 0;
  nowPlaying = state("playing", URI);
  const result = await desktop.playUri(URI);
  assert.equal(result.ok, true);
  assert.deepEqual(playCommands(), []);
});

test("the native fallback resumes the same paused song without restarting it", async () => {
  scripts.length = 0;
  nowPlaying = state("paused", URI);
  await desktop.playUri(URI);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(playCommands(), ['tell application "Spotify" to play']);
});

test("the native fallback starts a different song from the beginning", async () => {
  scripts.length = 0;
  nowPlaying = state("playing", "spotify:track:OTHER00000");
  await desktop.playUri(URI);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const commands = playCommands();
  assert.equal(commands[0], `tell application "Spotify" to play track "${URI}"`);
  assert.ok(commands.some((script) => script.includes("set player position to 0")));
});
