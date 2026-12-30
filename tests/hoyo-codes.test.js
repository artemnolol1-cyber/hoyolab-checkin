const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("hoyo-codes.js", "utf8");

function loadClient(mockFetchJson) {
  const context = {
    fetchJson: mockFetchJson,
    encodeURIComponent,
    Error
  };

  vm.runInNewContext(source, context);
  return context;
}

test("fetchHoyoCodes requests the correct Genshin endpoint and normalizes records", async () => {
  let requestedUrl = "";

  const context = loadClient(async url => {
    requestedUrl = url;
    return {
      game: "genshin",
      codes: [
        { id: 1, code: "  TESTCODE  ", status: "OK", game: "genshin", rewards: "  Primogem × 10  " },
        { id: 2, code: "EXPIRED", status: "NOT_OK", game: "genshin", rewards: "Mora" },
        { id: 3, code: "   ", status: "OK", game: "genshin", rewards: "Mora" },
        { id: 4, code: 12345, status: "OK", game: "genshin", rewards: null },
        null
      ]
    };
  });

  const result = await context.fetchHoyoCodes("genshin");

  assert.equal(requestedUrl, "https://hoyo-codes.seria.moe/codes?game=genshin");
  assert.equal(result.length, 1);
  assert.equal(result[0].code, "TESTCODE");
  assert.equal(result[0].rewards, "Primogem × 10");
  assert.equal(result[0].sourceId, 1);
  assert.equal(result[0].sourceGame, "genshin");
});

test("fetchHoyoCodes maps every supported game to the correct API key", async () => {
  const requestedUrls = [];
  const context = loadClient(async url => {
    requestedUrls.push(url);
    return { game: url.split("game=")[1], codes: [] };
  });

  for (const [gameKey, apiKey] of Object.entries({
    genshin: "genshin",
    hsr: "hkrpg",
    zzz: "nap",
    petit: "hyg"
  })) {
    await context.fetchHoyoCodes(gameKey);
    assert.equal(
      requestedUrls.at(-1),
      `https://hoyo-codes.seria.moe/codes?game=${apiKey}`
    );
  }
});

test("fetchHoyoCodes rejects unsupported games", async () => {
  const context = loadClient(async () => ({ game: "genshin", codes: [] }));
  await assert.rejects(
    context.fetchHoyoCodes("tot"),
    /Unsupported Hoyo Codes game: tot/
  );
});

test("fetchHoyoCodes rejects an unexpected API response shape", async () => {
  const context = loadClient(async () => ({ game: "genshin", codes: "not-an-array" }));
  await assert.rejects(
    context.fetchHoyoCodes("genshin"),
    /unexpected response/
  );
});

test("fetchHoyoCodes propagates network and HTTP errors", async () => {
  const context = loadClient(async () => {
    throw new Error("HTTP 503 Service Unavailable");
  });

  await assert.rejects(
    context.fetchHoyoCodes("genshin"),
    /HTTP 503 Service Unavailable/
  );
});
