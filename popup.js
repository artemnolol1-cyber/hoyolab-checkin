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

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const data = await chrome.storage.local.get({
      games: ["genshin", "hsr"],
      tgToken: "",
      tgChatId: "",
      lastStatus: "",
      lang: ""
    });

    lang = data.lang || detectLang();
    document.getElementById("lang").value = lang;
    applyLang();

    document.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = data.games.includes(cb.value);
    });
    document.getElementById("tgToken").value = data.tgToken;
    document.getElementById("tgChatId").value = data.tgChatId;
    document.getElementById("log").textContent = data.lastStatus;
  } catch (error) {
    console.error("Failed to load settings:", error);
    document.getElementById("log").textContent = "Failed to load settings.";
  }
});

document.getElementById("lang").addEventListener("change", async (e) => {
  lang = e.target.value;

  try {
    await chrome.storage.local.set({ lang });
    applyLang();
  } catch (error) {
    console.error("Failed to save language:", error);
    document.getElementById("log").textContent = "Failed to save language.";
  }
});

document.getElementById("saveBtn").addEventListener("click", async () => {
  const games = [...document.querySelectorAll('input[type="checkbox"]:checked')].map(cb => cb.value);
  const tgToken = document.getElementById("tgToken").value.trim();
  const tgChatId = document.getElementById("tgChatId").value.trim();

  try {
    await chrome.storage.local.set({ games, tgToken, tgChatId });
    document.getElementById("log").textContent = t(lang, "checking");
    sendMessage("manualCheckin", t(lang, "done"));
  } catch (error) {
    console.error("Failed to save settings:", error);
    document.getElementById("log").textContent = "Failed to save settings.";
  }
});

document.getElementById("testTgBtn").addEventListener("click", async () => {
  const tgToken = document.getElementById("tgToken").value.trim();
  const tgChatId = document.getElementById("tgChatId").value.trim();

  try {
    await chrome.storage.local.set({ tgToken, tgChatId });
    document.getElementById("log").textContent = t(lang, "sendingTest");
    sendMessage("testTelegram", t(lang, "done"));
  } catch (error) {
    console.error("Failed to save Telegram settings:", error);
    document.getElementById("log").textContent = "Failed to save Telegram settings.";
  }
});
