const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("hoyo-codes.js", "utf8");

function loadClient(mockFetchJson) {
  const context = {
    fetchJson: mockFetchJson,
    encodeURIComponent,
    AbortSignal,
    Error,
    Number,
    Array
  };

  vm.runInNewContext(source, context);
  return context;
}

test("fetchGachafeedCodes requests the correct endpoint and normalizes active records", async () => {
  let requestedUrl = "";
  let requestedOptions;

  const context = loadClient(async (url, options) => {
    requestedUrl = url;
    requestedOptions = options;
    return {
      game: "genshin",
      codes: [
        {
          game: "genshin",
          code: "  TESTCODE  ",
          status: "active",
          rewards: "  Primogem ×30  ",
          expiresAt: "2027-01-30T16:00:00.000Z",
          firstSeenAt: "2026-12-29T07:43:43.000Z",
          lastSeenAt: "2026-12-30T03:43:43.000Z",
          sources: ["hoyo-codes", "x-codes"],
          reports: 2,
          rewardsFromImage: true
        },
        { code: "EXPIRED", status: "expired", rewards: "Mora ×100" },
        { code: "   ", status: "active" },
        { code: 12345, status: "active" },
        null
      ]
    };
  });

  const result = await context.fetchGachafeedCodes("genshin");

  assert.equal(requestedUrl, "https://gachafeed.moe/api/codes/genshin");
  assert.ok(requestedOptions.signal instanceof AbortSignal);
  assert.equal(result.length, 1);
  assert.equal(result[0].code, "TESTCODE");
  assert.equal(result[0].rewards, "Primogem ×30");
  assert.equal(result[0].expiresAt, "2027-01-30T16:00:00.000Z");
  assert.deepEqual(JSON.parse(JSON.stringify(result[0].sources)), ["hoyo-codes", "x-codes"]);
  assert.equal(result[0].reports, 2);
  assert.equal(result[0].rewardsFromImage, true);
});

test("fetchGachafeedCodes maps all five supported games to their Gachafeed slugs", async () => {
  const requestedUrls = [];
  const context = loadClient(async url => {
    requestedUrls.push(url);
    return { game: url.split("/").at(-1), codes: [] };
  });

  for (const game of ["genshin", "hsr", "zzz", "petit", "hi3"]) {
    await context.fetchGachafeedCodes(game);
  }

  assert.deepEqual(requestedUrls, [
    "https://gachafeed.moe/api/codes/genshin",
    "https://gachafeed.moe/api/codes/hsr",
    "https://gachafeed.moe/api/codes/zzz",
    "https://gachafeed.moe/api/codes/petitplanet",
    "https://gachafeed.moe/api/codes/hi3"
  ]);
});

test("fetchGachafeedCodes rejects unsupported games", async () => {
  const context = loadClient(async () => ({ game: "tot", codes: [] }));
  await assert.rejects(
    context.fetchGachafeedCodes("tot"),
    /Unsupported Gachafeed game: tot/
  );
});

test("fetchGachafeedCodes rejects an unexpected API response shape", async () => {
  const context = loadClient(async () => ({ game: "genshin", codes: "not-an-array" }));
  await assert.rejects(
    context.fetchGachafeedCodes("genshin"),
    /unexpected response/
  );
});

test("fetchGachafeedCodes propagates network and HTTP errors", async () => {
  const context = loadClient(async () => {
    throw new Error("HTTP 503 Service Unavailable");
  });

  await assert.rejects(
    context.fetchGachafeedCodes("genshin"),
    /HTTP 503 Service Unavailable/
  );
});
