// Multi-game promo-code tracker.
// Runs on install/startup and on the regular hourly alarm.
// Fetching, discovery, persistence, and delivery are kept separate.

const PROMO_GAME_CONFIG = {
  genshin: { nameKey: "gameGenshin" },
  hsr: { nameKey: "gameHsr" },
  zzz: { nameKey: "gameZzz" },
  petit: { nameKey: "gamePetit" }
};

const KNOWN_PROMO_CODES_KEY = "knownPromoCodesByGame";
const PENDING_PROMO_NOTIFICATIONS_KEY = "pendingPromoNotifications";
const LEGACY_GENSHIN_KNOWN_CODES_KEY = "knownGenshinPromoCodes";
const LEGACY_GENSHIN_PENDING_CODES_KEY = "pendingGenshinPromoNotifications";
let isPromoCheckRunning = false;

function normalizePromoCode(code) {
  return String(code).trim().toUpperCase();
}

function escapePromoHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function formatPromoRewards(value, lang) {
  const locale = lang === "ru" ? "ru-RU" : "en-US";
  return String(value || (lang === "ru" ? "Не указаны" : "Not specified"))
    .split(";")
    .map(reward => {
      const trimmed = reward.trim();
      const formatted = trimmed.replace(/\*(\d+)/, (_, amount) =>
        " × " + Number(amount).toLocaleString(locale)
      );
      const name = trimmed.toLowerCase();
      let emoji = "🎁";
      if (name.includes("primogem")) emoji = "💎";
      else if (name.includes("stellar jade")) emoji = "💎";
      else if (name.includes("polychrome")) emoji = "💎";
      else if (name.includes("mora")) emoji = "💰";
      else if (name.includes("credit")) emoji = "💰";
      else if (name.includes("hero's wit")) emoji = "📘";
      else if (name.includes("enhancement ore")) emoji = "⛏️";
      return emoji + " " + formatted;
    });
}

function getPromoGameName(game, lang) {
  const config = PROMO_GAME_CONFIG[game];
  return config ? t(lang, config.nameKey) : game;
}

async function sendPromoTelegram(item, settings, lang) {
  if (!isChannelEnabled(settings, "telegram")) return false;
  const gameName = getPromoGameName(item.game, lang);
  const rewards = formatPromoRewards(item.rewards, lang)
    .map(reward => "• " + escapePromoHtml(reward)).join("\n");
  const isRu = lang === "ru";
  const text = [
    isRu ? "🎁 Новый промокод!" : "🎁 New promo code!",
    "🎮 " + escapePromoHtml(gameName),
    "✨ <b>" + escapePromoHtml(item.code) + "</b>",
    "",
    isRu ? "🎁 Награды:" : "🎁 Rewards:",
    rewards
  ].join("\n");

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${settings.tgToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: settings.tgChatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      }
    );
    if (!response.ok) return false;
    const result = await response.json();
    return result?.ok === true;
  } catch (error) {
    console.error("Promo notification failed for Telegram (network error).");
    return false;
  }
}

async function sendPromoDiscord(item, settings, lang) {
  if (!isChannelEnabled(settings, "discord")) return false;
  const gameName = getPromoGameName(item.game, lang);
  const rewards = formatPromoRewards(item.rewards, lang)
    .map(reward => "• " + reward).join("\n");
  const isRu = lang === "ru";
  const text = [
    isRu ? "🎁 **НОВЫЙ ПРОМОКОД**" : "🎁 **NEW PROMO CODE**",
    "🎮 **" + gameName + "**",
    "✨ **" + item.code + "**",
    "",
    isRu ? "🎁 **Награды**" : "🎁 **Rewards**",
    rewards
  ].join("\n");

  try {
    const response = await fetch(settings.discordWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text })
    });
    return response.ok;
  } catch (error) {
    console.error("Promo notification failed for Discord (network error).");
    return false;
  }
}

async function deliverPendingPromoNotifications(settings, lang, selectedGames = Object.keys(PROMO_GAME_CONFIG)) {
  const stored = await chrome.storage.local.get({
    [PENDING_PROMO_NOTIFICATIONS_KEY]: []
  });
  const pending = Array.isArray(stored[PENDING_PROMO_NOTIFICATIONS_KEY])
    ? stored[PENDING_PROMO_NOTIFICATIONS_KEY] : [];
  const remaining = [];

  for (const item of pending) {
    // Keep retries for games that are currently disabled; do not deliver them
    // until the user enables that game again.
    if (!selectedGames.includes(item.game)) {
      remaining.push(item);
      continue;
    }

    if (item.telegramPending) {
      if (!isChannelEnabled(settings, "telegram")) item.telegramPending = false;
      else if (await sendPromoTelegram(item, settings, lang)) item.telegramPending = false;
    }
    if (item.discordPending) {
      if (!isChannelEnabled(settings, "discord")) item.discordPending = false;
      else if (await sendPromoDiscord(item, settings, lang)) item.discordPending = false;
    }
    if (item.telegramPending || item.discordPending) remaining.push(item);
  }
  await chrome.storage.local.set({
    [PENDING_PROMO_NOTIFICATIONS_KEY]: remaining
  });
}

// Preserve the existing Genshin history and retry queue when upgrading
// from the previous single-game tracker to the multi-game storage format.
async function migrateLegacyGenshinPromoData(stored) {
  const knownByGame = stored[KNOWN_PROMO_CODES_KEY] &&
    typeof stored[KNOWN_PROMO_CODES_KEY] === "object" &&
    !Array.isArray(stored[KNOWN_PROMO_CODES_KEY])
    ? { ...stored[KNOWN_PROMO_CODES_KEY] } : {};

  if (!Array.isArray(knownByGame.genshin) &&
      Array.isArray(stored[LEGACY_GENSHIN_KNOWN_CODES_KEY])) {
    knownByGame.genshin = stored[LEGACY_GENSHIN_KNOWN_CODES_KEY];
  }

  const pending = Array.isArray(stored[PENDING_PROMO_NOTIFICATIONS_KEY])
    ? [...stored[PENDING_PROMO_NOTIFICATIONS_KEY]] : [];
  const legacyPending = Array.isArray(stored[LEGACY_GENSHIN_PENDING_CODES_KEY])
    ? stored[LEGACY_GENSHIN_PENDING_CODES_KEY] : [];

  for (const item of legacyPending) {
    if (!pending.some(existing =>
      existing.game === "genshin" && existing.code === item.code
    )) {
      pending.push({ ...item, game: "genshin" });
    }
  }

  await chrome.storage.local.set({
    [KNOWN_PROMO_CODES_KEY]: knownByGame,
    [PENDING_PROMO_NOTIFICATIONS_KEY]: pending
  });

  return { knownByGame, pending };
}

async function checkPromoCodes() {
  if (isPromoCheckRunning) return;
  isPromoCheckRunning = true;

  try {
    const lang = await getLang();
    const settings = await chrome.storage.local.get({
      games: ["genshin", "hsr"],
      tgToken: "",
      tgChatId: "",
      tgEnabled: null,
      discordWebhookUrl: "",
      discordEnabled: null
    });

    const selectedGames = Array.isArray(settings.games)
      ? settings.games.filter(game => PROMO_GAME_CONFIG[game]) : [];
    if (!selectedGames.length) return;

    const stored = await chrome.storage.local.get({
      [KNOWN_PROMO_CODES_KEY]: null,
      [PENDING_PROMO_NOTIFICATIONS_KEY]: [],
      [LEGACY_GENSHIN_KNOWN_CODES_KEY]: null,
      [LEGACY_GENSHIN_PENDING_CODES_KEY]: []
    });
    const { knownByGame, pending } = await migrateLegacyGenshinPromoData(stored);
    const updatedKnown = { ...knownByGame };
    const updatedPending = [...pending];

    for (const game of selectedGames) {
      try {
        const codes = await fetchHoyoCodes(game);
        const knownCodes = updatedKnown[game];
        const isFirstRun = !Array.isArray(knownCodes);
        const known = new Set(Array.isArray(knownCodes) ? knownCodes.map(normalizePromoCode) : []);

        if (isFirstRun) {
          // An empty first response is not a trustworthy baseline. Leave this
          // game uninitialized so a later successful response can establish it.
          if (!codes.length) {
            console.warn(`${getPromoGameName(game, lang)} returned no promo codes; baseline initialization skipped.`);
            continue;
          }

          // First check creates a baseline and intentionally sends no notifications.
          updatedKnown[game] = [...new Set(codes.map(item => normalizePromoCode(item.code)))];
          console.log(`${getPromoGameName(game, lang)} promo tracker initialized with ${codes.length} code(s).`);
          continue;
        }

        const newCodes = codes.filter(item => !known.has(normalizePromoCode(item.code)));
        updatedKnown[game] = [...new Set([...known, ...codes.map(item => normalizePromoCode(item.code))])];

        const telegramEnabled = isChannelEnabled(settings, "telegram");
        const discordEnabled = isChannelEnabled(settings, "discord");
        for (const item of newCodes) {
          const alreadyQueued = updatedPending.some(existing =>
            existing.game === game && existing.code === item.code
          );
          if (!alreadyQueued && (telegramEnabled || discordEnabled)) {
            updatedPending.push({
              ...item,
              game,
              telegramPending: telegramEnabled,
              discordPending: discordEnabled
            });
          }
        }

        if (newCodes.length) {
          console.log(`Found ${newCodes.length} new ${getPromoGameName(game, lang)} promo code(s).`);
        }
      } catch (error) {
        // One game's API failure must not block checks for the other games.
        console.error(`${getPromoGameName(game, lang)} promo-code check failed:`, error);
      }
    }

    // Persist discovery and delivery queue before attempting network sends.
    await chrome.storage.local.set({
      [KNOWN_PROMO_CODES_KEY]: updatedKnown,
      [PENDING_PROMO_NOTIFICATIONS_KEY]: updatedPending
    });

    await deliverPendingPromoNotifications(settings, lang, selectedGames);
  } catch (error) {
    console.error("Promo-code check failed:", error);
  } finally {
    isPromoCheckRunning = false;
  }
}

// Separate listeners keep promo checks out of the retryCheckin/manual Check-In path.
chrome.runtime.onInstalled.addListener(() => checkPromoCodes());
chrome.runtime.onStartup.addListener(() => checkPromoCodes());
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === "hourlyTick") checkPromoCodes();
});
