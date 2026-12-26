importScripts("md5.js", "i18n.js");

const BBS_API = "https://bbs-api-os.hoyolab.com";

// Notify about resin/stamina when it is within this many points of the maximum.
const RESOURCE_MARGIN = 10;

// Quick retries after a network error: every 5 minutes, at most 6 times in a row (30 minutes).
// After that the regular hourly schedule continues.
const RETRY_DELAY_MINUTES = 5;
const MAX_QUICK_RETRIES = 6;

// HoYoLAB may temporarily return -1004 while the PC/browser connection is starting.
// Retry this response once without notifying the user immediately.
const RETRYABLE_RETCODES = new Set([-1004]);
const RETCODE_RETRY_DELAY_MINUTES = 1;

// Result types that count as an error (badge, notification, repeat protection).
const ERROR_TYPES = new Set(["captcha", "fail", "net"]);

// Fetch JSON and fail explicitly on HTTP errors (fetch() does not reject on 4xx/5xx).
async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  }

  return response.json();
}

const GAMES = {
  genshin: {
    name: "Genshin Impact",
    gameId: 2,
    actId: "e202102251931481",
    url: "https://sg-hk4e-api.hoyolab.com/event/sol/sign",
    noteUrl: BBS_API + "/game_record/genshin/api/dailyNote",
    signGame: ""
  },
  hsr: {
    name: "Honkai: Star Rail",
    gameId: 6,
    actId: "e202303301540311",
    url: "https://sg-public-api.hoyolab.com/event/luna/os/sign",
    noteUrl: BBS_API + "/game_record/hkrpg/api/note",
    signGame: "hkrpg"
  },
  zzz: {
    name: "Zenless Zone Zero",
    gameId: 8,
    actId: "e202406031448091",
    url: "https://sg-act-nap-api.hoyolab.com/event/luna/zzz/os/sign",
    noteUrl: BBS_API + "/event/game_record_zzz/api/zzz/note",
    signGame: "zzz"
  },
  hi3: {
    name: "Honkai Impact 3rd",
    gameId: 1,
    actId: "e202110291205111",
    url: "https://sg-public-api.hoyolab.com/event/mani/sign",
    noteUrl: "",
    signGame: ""
  },
  petit: {
    name: "Petit Planet",
    actId: "e202611201450041",
    url: "https://sg-act-public-api.hoyolab.com/event/luna/hyg/os/sign",
    noteUrl: "",
    signGame: "hyg",
    clientType: "4",
    langInQuery: true,
    appVersion: "",
    langInHeader: true
  },
  tot: {
    name: "Tears of Themis",
    actId: "e202202281857121",
    url: "https://sg-act-public-api.hoyolab.com/event/luna/nxx/os/sign",
    noteUrl: "",
    signGame: "nxx",
    clientType: "5",
    langInBody: true,
    langInQuery: false,
    appVersion: "",
    langInHeader: false
  }
};

// The alarm is (re)created every time the worker wakes up if it is missing:
// Chrome does not guarantee that alarms survive a browser restart.
function ensureAlarm() {
  chrome.alarms.get("hourlyTick", (alarm) => {
    if (!alarm) chrome.alarms.create("hourlyTick", { periodInMinutes: 60 });
  });
}
ensureAlarm();

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  runAllTasks();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  runAllTasks();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "hourlyTick" || alarm.name === "retryCheckin") runAllTasks();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "manualCheckin") {
    runAllTasks(true).then(sendResponse);
    return true;
  }
  if (msg.action === "testTelegram") {
    (async () => {
      const lang = await getLang();
      const settings = await chrome.storage.local.get({
        tgToken: "", tgChatId: "", tgEnabled: null,
        discordWebhookUrl: "", discordEnabled: null
      });
      if (!isChannelEnabled(settings, "telegram")) {
        sendResponse({ text: t(lang, "tgFillFirst") });
        return;
      }
      const sent = await sendTelegram(t(lang, "tgTestText"), settings);
      sendResponse({ text: t(lang, sent ? "tgTestSent" : "tgTestFailed") });
    })();
    return true;
  }
  if (msg.action === "testDiscord") {
    (async () => {
      const lang = await getLang();
      const settings = await chrome.storage.local.get({
        tgToken: "", tgChatId: "", tgEnabled: null,
        discordWebhookUrl: "", discordEnabled: null
      });
      if (!isChannelEnabled(settings, "discord")) {
        sendResponse({ text: t(lang, "discordFillFirst") });
        return;
      }
      const sent = await sendDiscord(t(lang, "discordTestText"), settings);
      sendResponse({ text: t(lang, sent ? "discordTestSent" : "discordTestFailed") });
    })();
    return true;
  }
});

async function runAllTasks(force = false) {
  const checkinRes = await runCheckin(force);
  checkDailyNotes().catch((e) => console.error("checkDailyNotes:", e));
  return checkinRes;
}

// Interface language: the user's choice from the popup, or the browser language by default.
async function getLang() {
  const { lang } = await chrome.storage.local.get({ lang: "" });
  return lang || detectLang();
}

// Language code for the HoYoLAB API.
function apiLang(lang) {
  return lang === "ru" ? "ru-ru" : "en-us";
}

async function getHoyolabAuth() {
  const cookies = await chrome.cookies.getAll({ domain: "hoyolab.com" });
  const token = cookies.find(c => c.name === "ltoken_v2" || c.name === "cookie_token_v2");
  const uidCookie = cookies.find(c => c.name === "ltuid_v2" || c.name === "account_id_v2");
  return {
    loggedIn: Boolean(token),
    ltuid: uidCookie ? uidCookie.value : ""
  };
}

async function saveStatus(text) {
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const formatted = `[${time}]\n${text}`;
  await chrome.storage.local.set({ lastStatus: formatted });
  return formatted;
}

// Red "!" badge on the extension icon while the last check ended with an error.
function setErrorBadge(hasError) {
  chrome.action.setBadgeText({ text: hasError ? "!" : "" });
  if (hasError) chrome.action.setBadgeBackgroundColor({ color: "#e03131" });
}

// System notification (works without Telegram).
async function showDesktopNotification(text) {
  try {
    await chrome.notifications.create({
      type: "basic",
      iconUrl: "icon.png",
      title: "HoYoLAB Check-In",
      message: text
    });
  } catch (e) {
    console.error("Desktop notification failed:", e);
  }
}

// Schedules a quick retry after a network error (for example, the proxy is not up yet).
async function scheduleRetry() {
  const { retryCount } = await chrome.storage.local.get({ retryCount: 0 });
  if (retryCount >= MAX_QUICK_RETRIES) return;
  await chrome.storage.local.set({ retryCount: retryCount + 1 });
  chrome.alarms.create("retryCheckin", { delayInMinutes: RETRY_DELAY_MINUTES });
}

// Remembers the current error (key; empty string = no errors).
// Returns true only if this is a NEW error that has not been reported yet.
// The key contains the HoYoLAB date, so the same error repeats at most once a day.
async function trackError(key) {
  const { lastErrorKey } = await chrome.storage.local.get({ lastErrorKey: "" });
  if (lastErrorKey === key) return false;
  await chrome.storage.local.set({ lastErrorKey: key });
  return key !== "";
}

async function runCheckin(force = false) {
  const lang = await getLang();
  const settings = await chrome.storage.local.get({
    games: ["genshin", "hsr"],
    tgToken: "",
    tgChatId: "",
    tgEnabled: null,
    discordWebhookUrl: "",
    discordEnabled: null,
    lastSuccessDate: "",
    lastStatus: "",
    retcodeRetryAttempts: {}
  });

  // HoYoLAB day starts at 00:00 UTC+8.
  const hoyoDate = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  if (!force && settings.lastSuccessDate === hoyoDate) {
    setErrorBadge(false);
    return { status: "skip", text: settings.lastStatus || t(lang, "alreadyCollected") };
  }

  const auth = await getHoyolabAuth();
  if (!auth.loggedIn) {
    const text = t(lang, "noCookies");
    const msg = await saveStatus(text);
    const isNew = await trackError(hoyoDate + "|nologin");
    setErrorBadge(true);
    if (isNew) await showDesktopNotification(text);
    if (isNew || force) await sendNotifications(text, settings);
    return { status: "error", text: msg };
  }

  // Each result: { type: ok | already | noaccount | captcha | fail | net, key, text }
  const results = [];
  let allOk = true;
  let netError = false;
  let retcodeRetryNeeded = false;
  const retryAttempts = Object.fromEntries(
    Object.entries(settings.retcodeRetryAttempts || {}).filter(([key]) => key.startsWith(`${hoyoDate}:`))
  );

  for (const key of settings.games) {
    const game = GAMES[key];
    if (!game) continue;
    const params = { game: game.name };

    const headers = {
      "Content-Type": "application/json;charset=UTF-8",
      "Accept": "application/json, text/plain, */*",
      "x-rpc-client_type": game.clientType || "4"
    };
    if (game.appVersion !== "") headers["x-rpc-app_version"] = game.appVersion ?? "2.34.1";
    else if (game.appVersion === undefined) headers["x-rpc-app_version"] = "2.34.1";
    if (game.langInHeader !== false) headers["x-rpc-lang"] = apiLang(lang);
    if (game.signGame) headers["x-rpc-signgame"] = game.signGame;

    const query = game.langInQuery === false ? "" : `?lang=${apiLang(lang)}`;
    const body = { act_id: game.actId };
    if (game.langInBody) body.lang = apiLang(lang);

    try {
      const data = await fetchJson(`${game.url}${query}`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify(body)
      });

      if (data.retcode === 0) {
        if (data.data?.gt_result?.is_risk) {
          allOk = false;
          results.push({ type: "captcha", key: `${key}:captcha`, text: t(lang, "gameCaptcha", params) });
        } else {
          delete retryAttempts[`${hoyoDate}:${key}`];
          results.push({ type: "ok", key: `${key}:ok`, text: t(lang, "gameOk", params) });
        }
      } else if (data.retcode === -5003) {
        delete retryAttempts[`${hoyoDate}:${key}`];
        results.push({ type: "already", key: `${key}:already`, text: t(lang, "gameAlready", params) });
      } else if (data.retcode === -10002) {
        delete retryAttempts[`${hoyoDate}:${key}`];
        results.push({ type: "noaccount", key: `${key}:noaccount`, text: t(lang, "gameNoChar", params) });
      } else if (RETRYABLE_RETCODES.has(data.retcode)) {
        allOk = false;
        const retryKey = `${hoyoDate}:${key}`;
        if (!retryAttempts[retryKey]) {
          retryAttempts[retryKey] = 1;
          retcodeRetryNeeded = true;
          results.push({
            type: "retry",
            key: `${key}:retry:${data.retcode}`,
            text: t(lang, "gameRetry", { ...params, code: data.retcode })
          });
        } else {
          delete retryAttempts[retryKey];
          results.push({
            type: "fail",
            key: `${key}:fail:${data.retcode}`,
            text: t(lang, "gameFail", { ...params, code: data.retcode })
          });
        }
      } else {
        delete retryAttempts[`${hoyoDate}:${key}`];
        allOk = false;
        results.push({
          type: "fail",
          key: `${key}:fail:${data.retcode}`,
          text: t(lang, "gameFail", { ...params, code: data.retcode })
        });
      }
    } catch (e) {
      console.error(`[${game.name}] check-in request failed:`, e);
      allOk = false;
      netError = true;
      results.push({ type: "net", key: `${key}:net`, text: t(lang, "gameNet", params) });
    }
  }

  if (allOk && results.length > 0) {
    await chrome.storage.local.set({ lastSuccessDate: hoyoDate });
  }

  await chrome.storage.local.set({ retcodeRetryAttempts: retryAttempts });

  const lines = results.map(r => r.text).join("\n");
  const notificationLines = results.filter(r => r.type !== "retry").map(r => r.text).join("\n");
  const summary = await saveStatus(lines);

  // Optional notification services receive updates about successful check-ins and new errors.
  // Browser notifications remain independent of these services.
  const hasNew = results.some(r => r.type === "ok");
  const errors = results.filter(r => ERROR_TYPES.has(r.type));
  const errKey = errors.length ? hoyoDate + "|" + errors.map(e => e.key).join(",") : "";
  const errorIsNew = await trackError(errKey);

  setErrorBadge(errors.length > 0);

  if (retcodeRetryNeeded) {
    chrome.alarms.create("retryCheckin", { delayInMinutes: RETCODE_RETRY_DELAY_MINUTES });
  } else if (netError) {
    await scheduleRetry();
  } else {
    await chrome.storage.local.set({ retryCount: 0 });
  }

  if (errorIsNew) await showDesktopNotification(errors.map(e => e.text).join("\n"));

  if (hasNew || errorIsNew || (force && errors.length > 0)) {
    await sendNotifications(notificationLines, settings);
  }

  return { status: "done", text: summary };
}

async function checkDailyNotes() {
  const lang = await getLang();
  const settings = await chrome.storage.local.get({
    games: ["genshin", "hsr"],
    tgToken: "",
    tgChatId: "",
    tgEnabled: null,
    discordWebhookUrl: "",
    discordEnabled: null,
    resinCooldowns: {},
    dailyReminderDate: ""
  });

  if (!isChannelEnabled(settings, "telegram") && !isChannelEnabled(settings, "discord")) return;

  const auth = await getHoyolabAuth();
  if (!auth.loggedIn || !auth.ltuid) return;

  const cardsUrl = `${BBS_API}/game_record/card/wapi/getGameRecordCard?uid=${auth.ltuid}`;
  const cardsData = await fetchJson(cardsUrl, {
    credentials: "include",
    headers: getDsHeaders(lang)
  });
  if (cardsData.retcode !== 0 || !cardsData.data?.list) return;

  const alerts = [];
  const now = Date.now();
  const localHour = new Date().getHours();
  const gameDayKey = new Date(now - 4 * 3600 * 1000).toISOString().slice(0, 10);
  // Daily reminders: evening and night hours only, once per game day.
  const shouldCheckDailies = (localHour >= 21 || localHour < 4) && settings.dailyReminderDate !== gameDayKey;

  // Complete the daily check even when all daily tasks are already done.
  // If a notes request fails, leave the date unchanged so a later run can retry.
  let dailyCheckAttempted = false;
  let dailyCheckFailed = false;

  for (const key of settings.games) {
    const game = GAMES[key];
    if (!game || !game.noteUrl) continue;

    const card = cardsData.data.list.find(c => c.game_id === game.gameId);
    if (!card) continue;

    const noteUrl = `${game.noteUrl}?role_id=${card.game_role_id}&server=${card.region}`;

    try {
      const noteJson = await fetchJson(noteUrl, {
        credentials: "include",
        headers: getDsHeaders(lang)
      });

      if (shouldCheckDailies) dailyCheckAttempted = true;

      if (noteJson.retcode !== 0 || !noteJson.data) {
        if (shouldCheckDailies) dailyCheckFailed = true;
        continue;
      }

      const d = noteJson.data;
      const lastResinAlert = settings.resinCooldowns[key] || 0;
      const cooldownPassed = (now - lastResinAlert) > 6 * 3600 * 1000;

      if (key === "genshin") {
        const max = d.max_resin ?? 200;
        if (d.current_resin >= max - RESOURCE_MARGIN && cooldownPassed) {
          alerts.push(t(lang, "resinAlmostFull", { cur: d.current_resin, max }));
          settings.resinCooldowns[key] = now;
        }
        if (shouldCheckDailies && !d.is_extra_task_reward_received) {
          alerts.push(t(lang, "genshinDailyLeft", { cur: d.finished_task_num, max: d.total_task_num }));
        }
      } else if (key === "hsr") {
        const max = d.max_stamina ?? 240;
        if (d.current_stamina >= max - RESOURCE_MARGIN && cooldownPassed) {
          alerts.push(t(lang, "hsrStaminaAlmostFull", { cur: d.current_stamina, max }));
          settings.resinCooldowns[key] = now;
        }
        if (shouldCheckDailies && d.current_train_score < d.max_train_score) {
          alerts.push(t(lang, "hsrDailyLeft", { cur: d.current_train_score, max: d.max_train_score }));
        }
      } else if (key === "zzz") {
        const cur = d.energy?.progress?.current ?? 0;
        const max = d.energy?.progress?.max ?? 240;
        if (cur >= max - RESOURCE_MARGIN && cooldownPassed) {
          alerts.push(t(lang, "zzzEnergyAlmostFull", { cur, max }));
          settings.resinCooldowns[key] = now;
        }
        const vitalityCur = d.vitality?.current ?? 0;
        const vitalityMax = d.vitality?.max ?? 400;
        if (shouldCheckDailies && vitalityCur < vitalityMax) {
          alerts.push(t(lang, "zzzDailyLeft", { cur: vitalityCur, max: vitalityMax }));
        }
      }
    } catch (e) {
      console.error(`[${game.name}] daily notes request failed:`, e);
      if (shouldCheckDailies) dailyCheckFailed = true;
      // A failure for one game must not prevent checks for the remaining games.
      continue;
    }
  }

  if (shouldCheckDailies && dailyCheckAttempted && !dailyCheckFailed) {
    settings.dailyReminderDate = gameDayKey;
  }

  await chrome.storage.local.set({
    resinCooldowns: settings.resinCooldowns,
    dailyReminderDate: settings.dailyReminderDate
  });

  if (alerts.length > 0) {
    await sendNotifications(alerts.join("\n"), settings);
  }
}

// Request signature used by the HoYoLAB game record API.
function getDsHeaders(lang) {
  const salt = "6s25p5ox5y14umn1p61aqyyvbvvl3lrt";
  const ts = Math.floor(Date.now() / 1000);
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let r = "";
  for (let i = 0; i < 6; i++) r += chars[Math.floor(Math.random() * chars.length)];
  const sign = md5(`salt=${salt}&t=${ts}&r=${r}`);
  return {
    "DS": `${ts},${r},${sign}`,
    "x-rpc-app_version": "1.5.0",
    "x-rpc-client_type": "5",
    "x-rpc-language": apiLang(lang)
  };
}

// A missing toggle means this is an older installation: keep a configured channel enabled.
function isChannelEnabled(settings, channel) {
  if (channel === "telegram") {
    return settings.tgEnabled !== false && Boolean(settings.tgToken && settings.tgChatId);
  }
  return settings.discordEnabled !== false &&
    Boolean(settings.discordWebhookUrl?.startsWith("https://discord.com/api/webhooks/"));
}

// Send notifications to every enabled service independently.
async function sendNotifications(text, settings) {
  await Promise.all([
    sendTelegram(text, settings),
    sendDiscord(text, settings)
  ]);
}

// Sends a Telegram message. Returns true if Telegram accepted it, false otherwise.
async function sendTelegram(text, settings) {
  if (!isChannelEnabled(settings, "telegram")) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${settings.tgToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: settings.tgChatId, text })
    });
    if (!res.ok) {
      console.error("Telegram send failed, HTTP", res.status);
      return false;
    }
    return true;
  } catch (e) {
    // Do not log the exception: request URLs can contain the bot token.
    console.error("Telegram send failed due to a network error.");
    return false;
  }
}


// Sends a Discord webhook message. The URL is treated as a secret and is never logged.
async function sendDiscord(text, settings) {
  if (!isChannelEnabled(settings, "discord")) return false;
  try {
    const res = await fetch(settings.discordWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text })
    });
    if (!res.ok) {
      console.error("Discord webhook send failed, HTTP", res.status);
      return false;
    }
    return true;
  } catch (e) {
    // Do not log the exception: it may contain the secret webhook URL.
    console.error("Discord webhook send failed due to a network error.");
    return false;
  }
}
