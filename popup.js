let lang = "en";

// Applies the current language to every element with a data-i18n attribute.
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    el.textContent = t(lang, el.dataset.i18n);
  });
}

function sendMessage(action, fallbackText) {
  chrome.runtime.sendMessage({ action }, (res) => {
    const log = document.getElementById("log");
    const error = chrome.runtime.lastError;
    log.textContent = error ? error.message : (res?.text || fallbackText);
  });
}

function updateServiceVisibility(service) {
  const enabled = document.getElementById(`${service}Enabled`).checked;
  document.getElementById(`${service === "tg" ? "telegram" : "discord"}Fields`).hidden = !enabled;
}

const GAME_LABEL_KEYS = {
  genshin: "gameGenshin",
  hsr: "gameHsr",
  zzz: "gameZzz",
  hi3: "gameHi3",
  petit: "gamePetit",
  tot: "gameTot"
};

function updateGamesSummary() {
  const selected = [...document.querySelectorAll("#games input[type='checkbox']:checked")];
  const names = selected.map(cb => t(lang, GAME_LABEL_KEYS[cb.value] || cb.value));
  const summary = names.length
    ? t(lang, "gamesSelected", { count: names.length, games: names.join(", ") })
    : t(lang, "gamesNone");
  document.getElementById("gamesSummarySelected").textContent = summary;
}

async function saveNotificationSettings() {
  const tgToken = document.getElementById("tgToken").value.trim();
  const tgChatId = document.getElementById("tgChatId").value.trim();
  const discordWebhookUrl = document.getElementById("discordWebhookUrl").value.trim();
  const tgEnabled = document.getElementById("tgEnabled").checked;
  const discordEnabled = document.getElementById("discordEnabled").checked;

  await chrome.storage.local.set({
    tgToken,
    tgChatId,
    tgEnabled,
    discordWebhookUrl,
    discordEnabled
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const data = await chrome.storage.local.get({
      games: ["genshin", "hsr"],
      tgToken: "",
      tgChatId: "",
      tgEnabled: null,
      discordWebhookUrl: "",
      discordEnabled: null,
      lastStatus: "",
      lang: ""
    });

    lang = data.lang || detectLang();
    document.getElementById("lang").value = lang;
    applyLang();

    document.querySelectorAll("#games input[type='checkbox']").forEach(cb => {
      cb.checked = data.games.includes(cb.value);
    });
    updateGamesSummary();

    // Keep existing Telegram setups enabled when upgrading from a version without toggles.
    document.getElementById("tgEnabled").checked =
      data.tgEnabled ?? Boolean(data.tgToken && data.tgChatId);
    document.getElementById("discordEnabled").checked =
      data.discordEnabled ?? Boolean(data.discordWebhookUrl);

    document.getElementById("tgToken").value = data.tgToken;
    document.getElementById("tgChatId").value = data.tgChatId;
    document.getElementById("discordWebhookUrl").value = data.discordWebhookUrl;
    updateServiceVisibility("tg");
    updateServiceVisibility("discord");
    document.getElementById("log").textContent = data.lastStatus;
  } catch (error) {
    console.error("Failed to load settings:", error);
    document.getElementById("log").textContent = "Failed to load settings.";
  }
});

document.getElementById("tgEnabled").addEventListener("change", async () => {
  updateServiceVisibility("tg");
  await chrome.storage.local.set({ tgEnabled: document.getElementById("tgEnabled").checked });
});
document.getElementById("discordEnabled").addEventListener("change", async () => {
  updateServiceVisibility("discord");
  await chrome.storage.local.set({ discordEnabled: document.getElementById("discordEnabled").checked });
});

document.getElementById("lang").addEventListener("change", async (e) => {
  lang = e.target.value;

  try {
    await chrome.storage.local.set({ lang });
    applyLang();
    updateGamesSummary();
  } catch (error) {
    console.error("Failed to save language:", error);
    document.getElementById("log").textContent = "Failed to save language.";
  }
});

document.getElementById("games").addEventListener("change", updateGamesSummary);

document.getElementById("saveBtn").addEventListener("click", async () => {
  const games = [...document.querySelectorAll("#games input[type='checkbox']")]
    .filter(cb => cb.checked)
    .map(cb => cb.value);

  try {
    await saveNotificationSettings();
    await chrome.storage.local.set({ games });
    document.getElementById("log").textContent = t(lang, "checking");
    sendMessage("manualCheckin", t(lang, "done"));
  } catch (error) {
    console.error("Failed to save settings:", error);
    document.getElementById("log").textContent = "Failed to save settings.";
  }
});

document.getElementById("testTgBtn").addEventListener("click", async () => {
  try {
    await saveNotificationSettings();
    document.getElementById("log").textContent = t(lang, "sendingTest");
    sendMessage("testTelegram", t(lang, "done"));
  } catch (error) {
    console.error("Failed to save Telegram settings:", error);
    document.getElementById("log").textContent = "Failed to save Telegram settings.";
  }
});

document.getElementById("testDiscordBtn").addEventListener("click", async () => {
  try {
    await saveNotificationSettings();
    document.getElementById("log").textContent = t(lang, "sendingTest");
    sendMessage("testDiscord", t(lang, "done"));
  } catch (error) {
    console.error("Failed to save Discord settings:", error);
    document.getElementById("log").textContent = "Failed to save Discord settings.";
  }
});
