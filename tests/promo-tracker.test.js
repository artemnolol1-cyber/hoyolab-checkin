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
    fetchHoyoCodes: fetchCodes
  };

  vm.runInNewContext(source, context);
  return { context, storage };
}

test("an empty first API response does not initialize a game's baseline", async () => {
  const { context, storage } = loadTracker({
    games: ["genshin"],
    fetchCodes: async () => []
  });

  await context.checkPromoCodes();

  assert.equal(
    Object.hasOwn(storage.knownPromoCodesByGame, "genshin"),
    false
  );
  assert.deepEqual(storage.pendingPromoNotifications, []);
});

test("pending notifications for disabled games are retained and not delivered", async () => {
  const pendingItem = {
    game: "genshin",
    code: "RETRY_WHEN_ENABLED",
    rewards: "Primogem × 10",
    telegramPending: true,
    discordPending: true
  };
  const { context, storage } = loadTracker({
    games: ["hsr"],
    channelsEnabled: true,
    initialStorage: {
      knownPromoCodesByGame: { hsr: ["KNOWN_HSR_CODE"], genshin: ["OLD_GI_CODE"] },
      pendingPromoNotifications: [pendingItem]
    },
    fetchCodes: async game => game === "hsr"
      ? [{ code: "KNOWN_HSR_CODE", rewards: "Stellar Jade × 10" }]
      : []
  });

  let telegramCalls = 0;
  let discordCalls = 0;
  context.sendPromoTelegram = async () => { telegramCalls++; return true; };
  context.sendPromoDiscord = async () => { discordCalls++; return true; };

  await context.checkPromoCodes();

  assert.equal(telegramCalls, 0);
  assert.equal(discordCalls, 0);
  assert.deepEqual(
    JSON.parse(JSON.stringify(storage.pendingPromoNotifications)),
    [pendingItem]
  );
});
