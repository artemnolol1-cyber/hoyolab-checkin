// Genshin Impact promo-code tracker.
// Runs on install/startup and on the regular hourly alarm.
// Uses the existing game selection and Telegram/Discord settings.

const GENSHIN_PROMO_WIKI_API =
  "https://genshin-impact.fandom.com/api.php?action=parse&page=Promotional_Code&prop=wikitext&format=json";
const GENSHIN_PROMO_REDEEM_URL = "https://genshin.hoyoverse.com/en/gift?code=";
const KNOWN_CODES_KEY = "knownGenshinPromoCodes";
const PENDING_CODES_KEY = "pendingGenshinPromoNotifications";
let isPromoCheckRunning = false;

async function fetchGenshinPromoWikiText() {
  const data = await fetchJson(GENSHIN_PROMO_WIKI_API);
  const wikitext = data?.parse?.wikitext?.["*"];
  if (typeof wikitext !== "string" || !wikitext) {
    throw new Error("Genshin Wiki returned an unexpected response");
  }
  return wikitext;
}

function extractGenshinPromoRows(wikitext) {
  const section = wikitext.match(
    /==\s*Active Codes\s*==\s*([\s\S]*?)(?=\r?\n==|$)/i
  );
  if (!section) throw new Error("Active Codes section not found on Genshin Wiki");

  const rows = (section[1].match(
    /\{\{Code Row(?!\/Header|\/Footer)[\s\S]*?\}\}/g
  ) || [])
    .map(row => row.replace(/<!--[\s\S]*?-->/g, ""))
    .filter(row => !row.includes("|code|server|"));

  if (!rows.length) throw new Error("No promo-code rows found in Active Codes");
  return rows;
}

function parseGenshinPromoRows(rows) {
  const codes = [];
  for (const row of rows) {
    const content = row
      .replace(/^\{\{Code Row\s*/, "")
      .replace(/\}\}$/, "")
      .replace(/^\|/, "");
    const [rawCodes, server, rewards, discoveryDate, expiryDate] =
      content.split("|").map(value => value.trim());

    // A = all servers; G = global servers excluding China.
    if (!["A", "G"].includes(server) || !rawCodes) continue;

    for (const value of rawCodes.split(";")) {
      const code = value.trim();
      if (code) {
        codes.push({
          code,
          server,
          rewards: rewards || "",
          discoveryDate: discoveryDate || "",
          expiryDate: expiryDate || "unknown"
        });
      }
    }
  }
  return codes;
}

function getActiveGenshinPromoCodes(codes) {
  const todayUTC = new Date().toISOString().slice(0, 10);
  return codes.filter(item => {
    if (item.expiryDate === "unknown" || item.expiryDate === "indef") return true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate)) {
      return item.expiryDate >= todayUTC;
    }
    console.warn("Unknown Genshin promo expiry:", item.code, item.expiryDate);
    return false;
  });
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
      const formatted = reward.trim().replace(/\*(\d+)/, (_, amount) =>
        " × " + Number(amount).toLocaleString(locale)
      );
      const name = reward.trim().toLowerCase();
      let emoji = "🎁";
      if (name.includes("primogem")) emoji = "💎";
      else if (name.includes("mora")) emoji = "💰";
      else if (name.includes("hero's wit")) emoji = "📘";
      else if (name.includes("enhancement ore")) emoji = "⛏️";
      return emoji + " " + formatted;
    });
}

function getPromoExpiryLabel(item, lang) {
  if (item.expiryDate === "unknown") {
    return lang === "ru" ? "Неизвестен" : "Unknown";
  }
  if (item.expiryDate === "indef") {
    return lang === "ru" ? "Без ограничения срока" : "No expiration";
  }
  return item.expiryDate;
}

function getPromoServerLabel(item, lang) {
  if (item.server === "A") {
    return lang === "ru" ? "Все серверы" : "All servers";
  }
  return lang === "ru"
    ? "Все глобальные серверы (кроме CN)"
    : "All global servers (excluding CN)";
}

async function sendGenshinPromoTelegram(item, settings, lang) {
  if (!isChannelEnabled(settings, "telegram")) return false;
  const url = GENSHIN_PROMO_REDEEM_URL + encodeURIComponent(item.code);
  const isRu = lang === "ru";
  const rewards = formatPromoRewards(item.rewards, lang)
    .map(reward => "• " + escapePromoHtml(reward)).join("\n");
  const text = [
    isRu ? "🎁 Новый промокод Genshin Impact!" : "🎁 New Genshin Impact promo code!",
    '✨ <a href="' + escapePromoHtml(url) + '">' + escapePromoHtml(item.code) + "</a>",
    isRu ? "Нажми на код, чтобы перейти к активации." : "Tap the code to open the redemption page.",
    "",
    isRu ? "🎁 Награды:" : "🎁 Rewards:",
    rewards,
    "",
    (isRu ? "⏳ Срок действия: " : "⏳ Expires: ") + escapePromoHtml(getPromoExpiryLabel(item, lang)),
    (isRu ? "🌍 Серверы: " : "🌍 Servers: ") + escapePromoHtml(getPromoServerLabel(item, lang))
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
    console.error("Telegram promo notification failed (network error).");
    return false;
  }
}

async function sendGenshinPromoDiscord(item, settings, lang) {
  if (!isChannelEnabled(settings, "discord")) return false;
  const url = GENSHIN_PROMO_REDEEM_URL + encodeURIComponent(item.code);
  const isRu = lang === "ru";
  const rewards = formatPromoRewards(item.rewards, lang)
    .map(reward => "• " + reward).join("\n");
  const text = [
    isRu ? "🎁 **НОВЫЙ ПРОМОКОД GENSHIN IMPACT**" : "🎁 **NEW GENSHIN IMPACT PROMO CODE**",
    "✨ [" + item.code + "](" + url + ")",
    "",
    isRu ? "🎁 **Награды**" : "🎁 **Rewards**",
    rewards,
    "",
    (isRu ? "⏳ Срок действия: " : "⏳ Expires: ") + getPromoExpiryLabel(item, lang),
    (isRu ? "🌍 Серверы: " : "🌍 Servers: ") + getPromoServerLabel(item, lang),
    "",
    isRu ? "Нажми на промокод для активации!" : "Click the promo code to redeem it!"
  ].join("\n");

  try {
    const response = await fetch(settings.discordWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text })
    });
    return response.ok;
  } catch (error) {
    console.error("Discord promo notification failed (network error).");
    return false;
  }
}

async function deliverPendingGenshinPromoNotifications(settings, lang) {
  const stored = await chrome.storage.local.get({ [PENDING_CODES_KEY]: [] });
  const pending = Array.isArray(stored[PENDING_CODES_KEY])
    ? stored[PENDING_CODES_KEY] : [];
  const remaining = [];

  for (const item of pending) {
    if (item.telegramPending) {
      if (!isChannelEnabled(settings, "telegram")) item.telegramPending = false;
      else if (await sendGenshinPromoTelegram(item, settings, lang)) item.telegramPending = false;
    }
    if (item.discordPending) {
      if (!isChannelEnabled(settings, "discord")) item.discordPending = false;
      else if (await sendGenshinPromoDiscord(item, settings, lang)) item.discordPending = false;
    }
    if (item.telegramPending || item.discordPending) remaining.push(item);
  }
  await chrome.storage.local.set({ [PENDING_CODES_KEY]: remaining });
}

async function checkGenshinPromoCodes() {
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

    // Do not request the Wiki if Genshin is not selected.
    if (!Array.isArray(settings.games) || !settings.games.includes("genshin")) return;

    const wikitext = await fetchGenshinPromoWikiText();
    const activeCodes = getActiveGenshinPromoCodes(
      parseGenshinPromoRows(extractGenshinPromoRows(wikitext))
    );

    const stored = await chrome.storage.local.get({
      [KNOWN_CODES_KEY]: null,
      [PENDING_CODES_KEY]: []
    });
    const knownCodes = stored[KNOWN_CODES_KEY];
    const isFirstRun = knownCodes === null || knownCodes === undefined;
    const known = new Set(Array.isArray(knownCodes) ? knownCodes : []);

    if (isFirstRun) {
      // First run creates a baseline and intentionally sends no notifications.
      await chrome.storage.local.set({
        [KNOWN_CODES_KEY]: [...new Set(activeCodes.map(item => item.code))]
      });
      console.log(`Genshin promo tracker initialized with ${activeCodes.length} active code(s).`);
    } else {
      const newCodes = activeCodes.filter(item => !known.has(item.code));
      const pending = Array.isArray(stored[PENDING_CODES_KEY])
        ? stored[PENDING_CODES_KEY] : [];
      const telegramEnabled = isChannelEnabled(settings, "telegram");
      const discordEnabled = isChannelEnabled(settings, "discord");
      const newPending = newCodes
        .filter(() => telegramEnabled || discordEnabled)
        .map(item => ({
          ...item,
          telegramPending: telegramEnabled,
          discordPending: discordEnabled
        }));

      // Save discovery and the delivery queue before attempting network sends.
      await chrome.storage.local.set({
        [KNOWN_CODES_KEY]: [...new Set([...known, ...activeCodes.map(item => item.code)])],
        [PENDING_CODES_KEY]: [...pending, ...newPending]
      });
      if (newCodes.length) {
        console.log(`Found ${newCodes.length} new Genshin promo code(s).`);
      }
    }

    await deliverPendingGenshinPromoNotifications(settings, lang);
  } catch (error) {
    console.error("Genshin promo-code check failed:", error);
  } finally {
    isPromoCheckRunning = false;
  }
}

// Separate listeners keep promo checks out of the retryCheckin/manual Check-In path.
chrome.runtime.onInstalled.addListener(() => checkGenshinPromoCodes());
chrome.runtime.onStartup.addListener(() => checkGenshinPromoCodes());
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === "hourlyTick") checkGenshinPromoCodes();
});
