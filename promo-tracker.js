// Multi-game promo-code tracker.
// Runs on install/startup and on the regular hourly alarm.
// Fetching, discovery, persistence, and delivery are kept separate.

const PROMO_GAME_CONFIG = {
  genshin: { nameKey: "gameGenshin" },
  hsr: { nameKey: "gameHsr" },
  zzz: { nameKey: "gameZzz" },
  petit: { nameKey: "gamePetit" },
  hi3: { nameKey: "gameHi3" }
};

const KNOWN_PROMO_CODES_KEY = "knownPromoCodesByGame";
const PENDING_PROMO_NOTIFICATIONS_KEY = "pendingPromoNotifications";
const PROMO_SOURCE_BASELINE_KEY = "promoSourceBaselineByGame";
const LEGACY_GENSHIN_KNOWN_CODES_KEY = "knownGenshinPromoCodes";
const LEGACY_GENSHIN_PENDING_CODES_KEY = "pendingGenshinPromoNotifications";

// Official web redemption pages that accept a pre-filled code.
// HI3 redemption is handled in-game, so its promo codes remain plain text.
const PROMO_REDEEM_URLS = {
  genshin: "https://genshin.hoyoverse.com/en/gift?code=",
  hsr: "https://hsr.hoyoverse.com/gift?code=",
  zzz: "https://zenless.hoyoverse.com/redemption?code=",
  petit: "https://planet.hoyoverse.com/en-us/redeem?code="
};
let isPromoCheckRunning = false;

function normalizePromoCode(code) {
  return String(code).trim().toUpperCase();
}

function escapePromoHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function splitPromoRewardItems(value) {
  const rewards = String(value || "").trim();
  if (!rewards) return [];

  // Older providers used semicolons and "*10"; Gachafeed uses commas and "×10".
  if (rewards.includes(";")) {
    return rewards.split(";").map(item => item.trim()).filter(Boolean);
  }

  // Split only at the comma before the next "Reward × amount" item.
  // This keeps thousands separators such as "20,000" intact.
  return rewards
    .split(/,\s*(?=[^,]+?\s*[×*]\s*[\d,]+(?:,|$))/)
    .map(item => item.trim())
    .filter(Boolean);
}

function formatPromoRewards(value, lang) {
  const locale = lang === "ru" ? "ru-RU" : "en-US";
  return splitPromoRewardItems(value).map(reward => {
    const formatted = reward.replace(/\s*[×*]\s*([\d,]+)/, (_, amount) =>
      " × " + Number(amount.replace(/,/g, "")).toLocaleString(locale)
    );
    const name = reward.toLowerCase();
    let emoji = "🎁";
    if (name.includes("primogem") || name.includes("stellar jade") ||
        name.includes("polychrome") || name.includes("crystal")) emoji = "💎";
    else if (name.includes("mora") || name.includes("credit") ||
        name.includes("coin") || name.includes("denny")) emoji = "💰";
    else if (name.includes("hero's wit") || name.includes("traveler’s guide") ||
        name.includes("traveler's guide")) emoji = "📘";
    else if (name.includes("enhancement ore")) emoji = "⛏️";
    return emoji + " " + formatted;
  });
}

function getPromoGameName(game, lang) {
  const config = PROMO_GAME_CONFIG[game];
  return config ? t(lang, config.nameKey) : game;
}

function getPromoCodeRedeemUrl(game, code) {
  const baseUrl = PROMO_REDEEM_URLS[game];
  return baseUrl ? baseUrl + encodeURIComponent(String(code)) : null;
}

function escapePromoMarkdownLinkText(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\[/g, "\\\\[").replace(/\]/g, "\\\\]");
}

async function sendPromoTelegram(item, settings, lang) {
  if (!isChannelEnabled(settings, "telegram")) return false;
  const gameName = getPromoGameName(item.game, lang);
  const rewards = formatPromoRewards(item.rewards, lang);
  const isRu = lang === "ru";
  const redeemUrl = getPromoCodeRedeemUrl(item.game, item.code);
  const promoCode = escapePromoHtml(item.code);
  const promoCodeText = redeemUrl
    ? '<a href="' + escapePromoHtml(redeemUrl) + '">' + promoCode + "</a>"
    : "<b>" + promoCode + "</b>";
  const lines = [
    isRu ? "🎁 Новый промокод!" : "🎁 New promo code!",
    "🎮 " + escapePromoHtml(gameName),
    "✨ " + promoCodeText
  ];
  if (rewards.length) {
    lines.push(
      "",
      isRu ? "🎁 Награды:" : "🎁 Rewards:",
      rewards.map(reward => "• " + escapePromoHtml(reward)).join("\n")
    );
  }
  const text = lines.join("\n");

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
  const rewards = formatPromoRewards(item.rewards, lang);
  const isRu = lang === "ru";
  const redeemUrl = getPromoCodeRedeemUrl(item.game, item.code);
  const promoCode = escapePromoMarkdownLinkText(item.code);
  const promoCodeText = redeemUrl
    ? "[" + promoCode + "](" + redeemUrl + ")"
    : "**" + promoCode + "**";
  const lines = [
    isRu ? "🎁 **НОВЫЙ ПРОМОКОД**" : "🎁 **NEW PROMO CODE**",
    "🎮 **" + gameName + "**",
    "✨ " + promoCodeText
  ];
  if (rewards.length) {
    lines.push(
      "",
      isRu ? "🎁 **Награды**" : "🎁 **Rewards**",
      rewards.map(reward => "• " + reward).join("\n")
    );
  }
  const text = lines.join("\n");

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
      [LEGACY_GENSHIN_PENDING_CODES_KEY]: [],
      [PROMO_SOURCE_BASELINE_KEY]: {}
    });
    const { knownByGame, pending } = await migrateLegacyGenshinPromoData(stored);
    const baselineByGame = stored[PROMO_SOURCE_BASELINE_KEY] &&
      typeof stored[PROMO_SOURCE_BASELINE_KEY] === "object" &&
      !Array.isArray(stored[PROMO_SOURCE_BASELINE_KEY])
      ? { ...stored[PROMO_SOURCE_BASELINE_KEY] } : {};
    const updatedKnown = { ...knownByGame };
    const updatedPending = [...pending];

    for (const game of selectedGames) {
      try {
        const codes = await fetchGachafeedCodes(game);
        const knownCodes = updatedKnown[game];
        const known = new Set(Array.isArray(knownCodes) ? knownCodes.map(normalizePromoCode) : []);
        const needsGachafeedBaseline = baselineByGame[game] !== "gachafeed";

        if (needsGachafeedBaseline) {
          // An empty response without any previous history is not a trustworthy
          // baseline. Retry later rather than silently initializing from it.
          if (!codes.length) {
            console.warn(`${getPromoGameName(game, lang)} returned no promo codes; Gachafeed baseline initialization skipped.`);
            continue;
          }

          // Merge the new source's active codes with existing history without
          // generating notifications during the one-time source migration.
          updatedKnown[game] = [...new Set([
            ...known,
            ...codes.map(item => normalizePromoCode(item.code))
          ])];
          baselineByGame[game] = "gachafeed";
          console.log(`${getPromoGameName(game, lang)} promo history synchronized with Gachafeed (${codes.length} active code(s); notifications suppressed).`);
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
      [PENDING_PROMO_NOTIFICATIONS_KEY]: updatedPending,
      [PROMO_SOURCE_BASELINE_KEY]: baselineByGame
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
