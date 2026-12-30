const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("promo-tracker.js", "utf8");

function loadTracker({ initialStorage, games, fetchCodes, channelsEnabled = false }) {
  const storage = structuredClone({
    games,
    knownPromoCodesByGame: {},
    pendingPromoNotifications: [],
    promoSourceBaselineByGame: {},
    knownGenshinPromoCodes: null,
    pendingGenshinPromoNotifications: [],
    tgToken: channelsEnabled ? "test-token" : "",
    tgChatId: channelsEnabled ? "test-chat" : "",
    tgEnabled: channelsEnabled,
    discordWebhookUrl: channelsEnabled ? "https://discord.com/api/webhooks/test" : "",
    discordEnabled: channelsEnabled,
    ...initialStorage
  });

  const context = {
    console,
    Set,
    String,
    Object,
    Array,
    Error,
    JSON,
    Number,
    chrome: {
      storage: {
        local: {
          async get(defaults) {
            if (Array.isArray(defaults)) {
              return Object.fromEntries(defaults.map(key => [key, storage[key]]));
            }
            return { ...defaults, ...storage };
          },
          async set(values) {
            Object.assign(storage, structuredClone(values));
          }
        }
      },
      runtime: {
        onInstalled: { addListener() {} },
        onStartup: { addListener() {} }
      },
      alarms: { onAlarm: { addListener() {} } }
    },
    getLang: async () => "en",
    t: (_lang, key) => key,
    isChannelEnabled: () => channelsEnabled,
    fetchGachafeedCodes: fetchCodes,
    fetch: async () => ({ ok: true, json: async () => ({ ok: true }) })
  };

  vm.runInNewContext(source, context);
  return { context, storage };
}

test("an empty first API response without existing history does not initialize a baseline", async () => {
  const { context, storage } = loadTracker({
    games: ["genshin"],
    fetchCodes: async () => []
  });

  await context.checkPromoCodes();

  assert.equal(Object.hasOwn(storage.knownPromoCodesByGame, "genshin"), false);
  assert.equal(Object.hasOwn(storage.promoSourceBaselineByGame, "genshin"), false);
  assert.deepEqual(storage.pendingPromoNotifications, []);
});

test("the first Gachafeed sync merges history silently and preserves pending retries", async () => {
  const pendingItem = {
    game: "genshin",
    code: "PENDING_RETRY",
    rewards: "Primogem × 10",
    telegramPending: true,
    discordPending: true
  };
  const existingHistory = {
    genshin: ["OLD_GI_CODE", "SHARED_CODE"],
    hsr: ["OLD_HSR_CODE"],
    zzz: ["OLD_ZZZ_CODE"],
    petit: ["OLD_PETIT_CODE"]
  };
  const { context, storage } = loadTracker({
    games: ["genshin", "hsr", "zzz", "petit", "hi3"],
    channelsEnabled: true,
    initialStorage: {
      knownPromoCodesByGame: existingHistory,
      pendingPromoNotifications: [pendingItem]
    },
    fetchCodes: async game => [{ code: "SHARED_CODE" }, { code: `${game.toUpperCase()}_CURRENT` }]
  });

  let telegramCalls = 0;
  let discordCalls = 0;
  context.sendPromoTelegram = async () => { telegramCalls++; return false; };
  context.sendPromoDiscord = async () => { discordCalls++; return false; };

  await context.checkPromoCodes();

  for (const game of ["genshin", "hsr", "zzz", "petit", "hi3"]) {
    assert.equal(storage.promoSourceBaselineByGame[game], "gachafeed");
    assert.ok(storage.knownPromoCodesByGame[game].includes("SHARED_CODE"));
    assert.ok(storage.knownPromoCodesByGame[game].includes(`${game.toUpperCase()}_CURRENT`));
  }
  assert.ok(storage.knownPromoCodesByGame.genshin.includes("OLD_GI_CODE"));
  assert.ok(storage.knownPromoCodesByGame.hsr.includes("OLD_HSR_CODE"));
  assert.equal(telegramCalls, 1);
  assert.equal(discordCalls, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(storage.pendingPromoNotifications)), [pendingItem]);
});

test("a failed first request does not mark the Gachafeed baseline", async () => {
  let shouldFail = true;
  const { context, storage } = loadTracker({
    games: ["genshin"],
    initialStorage: {
      knownPromoCodesByGame: { genshin: ["PREVIOUSLY_KNOWN"] }
    },
    fetchCodes: async () => {
      if (shouldFail) throw new Error("temporary API failure");
      return [{ code: "CURRENT_ACTIVE" }];
    }
  });

  await context.checkPromoCodes();
  assert.equal(Object.hasOwn(storage.promoSourceBaselineByGame, "genshin"), false);
  assert.deepEqual(storage.knownPromoCodesByGame.genshin, ["PREVIOUSLY_KNOWN"]);

  shouldFail = false;
  await context.checkPromoCodes();
  assert.equal(storage.promoSourceBaselineByGame.genshin, "gachafeed");
  assert.ok(storage.knownPromoCodesByGame.genshin.includes("CURRENT_ACTIVE"));
  assert.deepEqual(storage.pendingPromoNotifications, []);
});

test("codes discovered after a game's baseline are queued as new notifications", async () => {
  const { context, storage } = loadTracker({
    games: ["genshin"],
    channelsEnabled: true,
    initialStorage: {
      knownPromoCodesByGame: { genshin: ["KNOWN_CODE"] },
      promoSourceBaselineByGame: { genshin: "gachafeed" }
    },
    fetchCodes: async () => [
      { code: "KNOWN_CODE", rewards: "Primogem ×10" },
      { code: "NEW_CODE", rewards: "Primogem ×30" }
    ]
  });

  context.sendPromoTelegram = async () => false;
  context.sendPromoDiscord = async () => false;

  await context.checkPromoCodes();

  assert.equal(storage.pendingPromoNotifications.length, 1);
  assert.equal(storage.pendingPromoNotifications[0].code, "NEW_CODE");
  assert.equal(storage.pendingPromoNotifications[0].telegramPending, true);
  assert.equal(storage.pendingPromoNotifications[0].discordPending, true);
  assert.ok(storage.knownPromoCodesByGame.genshin.includes("NEW_CODE"));
});

test("Gachafeed reward strings preserve thousands separators and legacy reward syntax", () => {
  const { context } = loadTracker({
    games: [],
    fetchCodes: async () => []
  });

  assert.deepEqual(
    Array.from(context.formatPromoRewards("W-Engine Energy Module ×1, Denny ×20,000", "en")),
    ["🎁 W-Engine Energy Module × 1", "💰 Denny × 20,000"]
  );
  assert.deepEqual(
    Array.from(context.formatPromoRewards("Primogem*10; Mora*1000", "en")),
    ["💎 Primogem × 10", "💰 Mora × 1,000"]
  );
  assert.deepEqual(Array.from(context.formatPromoRewards("", "en")), []);
});

test("Telegram notification omits the rewards section when rewards are unavailable", async () => {
  let sentText = "";
  const { context } = loadTracker({
    games: [],
    channelsEnabled: true,
    fetchCodes: async () => []
  });
  context.fetch = async (_url, options) => {
    sentText = JSON.parse(options.body).text;
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const sent = await context.sendPromoTelegram(
    { game: "genshin", code: "NO_REWARDS_CODE", rewards: "" },
    { tgToken: "test-token", tgChatId: "test-chat", tgEnabled: true },
    "en"
  );

  assert.equal(sent, true);
  assert.match(sentText, /NO_REWARDS_CODE/);
  assert.doesNotMatch(sentText, /Rewards:/);
});

test("an empty Gachafeed response does not initialize a baseline when old history exists", async () => {
  let codes = [];
  const { context, storage } = loadTracker({
    games: ["genshin"],
    initialStorage: {
      knownPromoCodesByGame: { genshin: ["PREVIOUSLY_KNOWN"] }
    },
    fetchCodes: async () => codes
  });

  await context.checkPromoCodes();

  assert.equal(Object.hasOwn(storage.promoSourceBaselineByGame, "genshin"), false);
  assert.deepEqual(storage.knownPromoCodesByGame.genshin, ["PREVIOUSLY_KNOWN"]);
  assert.deepEqual(storage.pendingPromoNotifications, []);

  codes = [{ code: "CURRENT_ACTIVE" }];
  await context.checkPromoCodes();

  assert.equal(storage.promoSourceBaselineByGame.genshin, "gachafeed");
  assert.ok(storage.knownPromoCodesByGame.genshin.includes("CURRENT_ACTIVE"));
  assert.deepEqual(storage.pendingPromoNotifications, []);
});
