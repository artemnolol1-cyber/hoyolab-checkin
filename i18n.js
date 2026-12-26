// Translations for the extension UI and notifications.
// Loaded by the background service worker (importScripts) and by the popup (<script>).

const STRINGS = {
  ru: {
    // popup
    gamesTitle: "Игры",
    gamesSelected: "{count} выбрано · {games}",
    gamesNone: "Ничего не выбрано",
    gameGenshin: "Genshin Impact",
    gameHsr: "Honkai: Star Rail",
    gameZzz: "Zenless Zone Zero",
    gameHi3: "Honkai Impact 3rd",
    gamePetit: "Petit Planet",
    gameTot: "Tears of Themis",
    notificationsTitle: "Уведомления",
    tgTokenLabel: "Токен бота",
    tgChatIdLabel: "Chat ID",
    discordWebhookLabel: "Ссылка Webhook",
    telegramTitle: "Telegram (необязательно)",
    languageTitle: "Язык",
    saveBtn: "Сохранить и проверить",
    testTgBtn: "Тест Telegram",
    testDiscordBtn: "Тест Discord",
    checking: "Проверяю...",
    sendingTest: "Отправляю тест...",
    done: "Готово",

    // check-in status
    noCookies: "❌ Не найдены куки. Войдите на hoyolab.com в этом браузере.",
    alreadyCollected: "Сегодня награды уже собраны",
    gameOk: "✅ {game}: отметка выполнена",
    gameAlready: "ℹ️ {game}: уже отмечено сегодня",
    gameNoChar: "ℹ️ {game}: персонаж не найден",
    gameCaptcha: "ℹ️ {game}: нужна капча на сайте HoYoLAB",
    gameFail: "❌ {game}: ошибка (retcode={code})",
    gameRetry: "⏳ {game}: временная ошибка (retcode={code}), повтор через минуту",
    gameNet: "❌ {game}: ошибка сети",

    // Telegram test
    tgFillFirst: "❌ Сначала заполните Bot Token и Chat ID",
    tgTestText: "✅ Тестовое уведомление от HoYoLAB Auto Check-In!",
    tgTestSent: "📨 Тестовое сообщение отправлено в Telegram",
    tgTestFailed: "❌ Не удалось отправить сообщение. Проверьте токен, Chat ID и нажмите Start у своего бота.",

    // Discord test
    discordFillFirst: "❌ Сначала включите Discord и укажите Webhook URL",
    discordTestText: "✅ Тестовое уведомление от HoYoLAB Auto Check-In!",
    discordTestSent: "📨 Тестовое сообщение отправлено в Discord",
    discordTestFailed: "❌ Не удалось отправить сообщение. Проверьте Webhook URL.",

    // resin / daily reminders
    resinAlmostFull: "🌙 Genshin Impact: смола почти полная ({cur}/{max})",
    genshinDailyLeft: "❗ Genshin Impact: не забрана награда за ежедневные поручения ({cur}/{max})",
    hsrStaminaAlmostFull: "🔋 Honkai: Star Rail: энергия почти полная ({cur}/{max})",
    hsrDailyLeft: "❗ Honkai: Star Rail: не закрыта ежедневная тренировка ({cur}/{max})",
    zzzEnergyAlmostFull: "⚡ Zenless Zone Zero: заряд аккумулятора почти полон ({cur}/{max})",
    zzzDailyLeft: "❗ Zenless Zone Zero: не закрыта ежедневная активность ({cur}/{max})"
  },

  en: {
    // popup
    gamesTitle: "Games",
    gamesSelected: "{count} selected · {games}",
    gamesNone: "None selected",
    gameGenshin: "Genshin Impact",
    gameHsr: "Honkai: Star Rail",
    gameZzz: "Zenless Zone Zero",
    gameHi3: "Honkai Impact 3rd",
    gamePetit: "Petit Planet",
    gameTot: "Tears of Themis",
    notificationsTitle: "Notifications",
    tgTokenLabel: "Bot Token",
    tgChatIdLabel: "Chat ID",
    discordWebhookLabel: "Webhook URL",
    telegramTitle: "Telegram (optional)",
    languageTitle: "Language",
    saveBtn: "Save and check",
    testTgBtn: "Test Telegram",
    testDiscordBtn: "Test Discord",
    checking: "Checking...",
    sendingTest: "Sending test...",
    done: "Done",

    // check-in status
    noCookies: "❌ Cookies not found. Log in to hoyolab.com in this browser.",
    alreadyCollected: "Today's rewards are already collected",
    gameOk: "✅ {game}: check-in done",
    gameAlready: "ℹ️ {game}: already checked in today",
    gameNoChar: "ℹ️ {game}: no character found",
    gameCaptcha: "ℹ️ {game}: captcha required on the HoYoLAB site",
    gameFail: "❌ {game}: error (retcode={code})",
    gameRetry: "⏳ {game}: temporary error (retcode={code}), retrying in one minute",
    gameNet: "❌ {game}: network error",

    // Telegram test
    tgFillFirst: "❌ Fill in Bot Token and Chat ID first",
    tgTestText: "✅ Test notification from HoYoLAB Auto Check-In!",
    tgTestSent: "📨 Test message sent to Telegram",
    tgTestFailed: "❌ Could not send the message. Check the token and Chat ID, and press Start in your bot.",

    // Discord test
    discordFillFirst: "❌ Enable Discord and enter a Webhook URL first",
    discordTestText: "✅ Test notification from HoYoLAB Auto Check-In!",
    discordTestSent: "📨 Test message sent to Discord",
    discordTestFailed: "❌ Could not send the message. Check the Webhook URL.",

    // resin / daily reminders
    resinAlmostFull: "🌙 Genshin Impact: resin almost full ({cur}/{max})",
    genshinDailyLeft: "❗ Genshin Impact: daily commissions reward not claimed ({cur}/{max})",
    hsrStaminaAlmostFull: "🔋 Honkai: Star Rail: Trailblaze Power almost full ({cur}/{max})",
    hsrDailyLeft: "❗ Honkai: Star Rail: Daily Training not completed ({cur}/{max})",
    zzzEnergyAlmostFull: "⚡ Zenless Zone Zero: battery charge almost full ({cur}/{max})",
    zzzDailyLeft: "❗ Zenless Zone Zero: daily vitality not completed ({cur}/{max})"
  }
};

// Default language: Russian if the browser UI is Russian, English otherwise.
function detectLang() {
  let ui = "en";
  try { ui = chrome.i18n.getUILanguage() || "en"; } catch (e) {}
  return ui.toLowerCase().startsWith("ru") ? "ru" : "en";
}

// Returns the translated string, replacing {placeholders} with params.
function t(lang, key, params = {}) {
  const table = STRINGS[lang] || STRINGS.en;
  let s = table[key] ?? STRINGS.en[key] ?? key;
  for (const [name, value] of Object.entries(params)) {
    s = s.split(`{${name}}`).join(String(value));
  }
  return s;
}
