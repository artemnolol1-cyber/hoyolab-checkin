# HoYoLAB Auto Check-In

[![Latest Release](https://img.shields.io/github/v/release/artemnolol1-cyber/hoyolab-checkin?style=flat-square)](https://github.com/artemnolol1-cyber/hoyolab-checkin/releases/latest)  
[![Downloads](https://img.shields.io/github/downloads/artemnolol1-cyber/hoyolab-checkin/total?style=flat-square)](https://github.com/artemnolol1-cyber/hoyolab-checkin/releases)  
[![License](https://img.shields.io/github/license/artemnolol1-cyber/hoyolab-checkin?style=flat-square)](LICENSE)  
![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue?style=flat-square)

**English** | [Русский](README.ru.md)

A browser extension that automatically collects the daily HoYoLAB check-in rewards for HoYoverse games (**Genshin Impact**, **Honkai: Star Rail**, **Zenless Zone Zero**, **Honkai Impact 3rd**, **Petit Planet**, **Tears of Themis**), sends reminders when your resin/stamina is almost full or your dailies are not done, and tracks new promo codes for five games.

## Screenshots

### Extension Interface

![HoYoLAB Auto Check-In extension interface](screenshots/extension-interface.png)

### Telegram Notifications

![Telegram notifications for resin, daily tasks, and connection testing](screenshots/telegram-notifications.png)

### Discord Notifications

![Discord notifications for resin, daily tasks, and connection testing](screenshots/discord-notifications.png)

## Download

**[Download the latest release](https://github.com/artemnolol1-cyber/hoyolab-checkin/releases/latest)**

Open the release page and download the `.zip` archive from the **Assets** section.

See the [changelog](CHANGELOG.md) for version history.

## Feedback and bug reports

Found a bug or have an idea for an improvement? [Open an issue](https://github.com/artemnolol1-cyber/hoyolab-checkin/issues/new/choose) and choose **Bug report** or **Feature request**. You can write in English or Russian.

Please do not post passwords, HoYoLAB cookies, Telegram bot tokens, Chat IDs, or other private account information.

## Installation
1. **Unpack the archive** into a permanent folder (for example, `C:\\Extensions\\hoyolab-checkin`) so it does not get deleted when you clean up your Downloads folder.
2. Open the extensions page in your browser (Chrome, Edge, Yandex Browser, etc.): `chrome://extensions/`
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the extension folder.
5. Pin the extension icon to the toolbar (puzzle icon menu).

## Setup
1. Log in to **hoyolab.com** in the same browser.
2. *(For resin and daily reminders)* Open your profile on **hoyolab.com** -> **Privacy settings** and make sure **Real-Time Notes** (Battle Chronicle) is enabled.
3. Click the extension icon, choose your games and press **Save and check**.
4. *(Optional)* Configure one or both notification services:
   - **Telegram:** create a bot with `@BotFather`, get your Chat ID from `@userinfobot`, enter both values and click **Test Telegram**. Open your bot in Telegram and press Start.
   - **Discord:** create a webhook in your Discord server's channel settings, paste its URL into the extension and click **Test Discord**. Keep the webhook URL private.
5. *(Optional)* Choose the interface language (English or Russian) in the popup. By default it follows your browser language.

### Notifications

The extension supports two types of notifications:

**Browser notifications**
- New check-in errors and other check-in issues.

**Telegram and Discord notifications**
- New successful check-in results.
- New check-in errors.
- Resin or energy is almost full.
- Daily tasks have not been completed.
- New promo codes for Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Petit Planet, and Honkai Impact 3rd, including the game name, code, and listed rewards.

Configure either service or both. Telegram requires a Bot Token and Chat ID; Discord requires a Webhook URL. The two services work independently. Resin/energy and daily task reminders, as well as promo-code alerts, are sent to the enabled messaging services, not as browser notifications.

### Promo code tracking

The extension checks [Gachafeed](https://gachafeed.moe/) for active promo codes for **Genshin Impact**, **Honkai: Star Rail**, **Zenless Zone Zero**, **Petit Planet**, and **Honkai Impact 3rd**. Checks run when the extension is installed or the browser starts, and then alongside the regular hourly check. After the update, the first successful response for each game silently merges Gachafeed's active codes with the existing local history; it does not generate notifications for previously known codes. Existing pending notifications are preserved. Only codes discovered on later checks trigger new alerts. Notifications include the game, code, and rewards when provided by Gachafeed. Delivery to each enabled service is retried independently if needed.

Promo-code tracking currently supports these five games; daily check-ins support all six games listed above. Tears of Themis remains available for daily check-ins but is not currently supported by the promo-code tracker. The tracker relies on a third-party data source, and code availability may vary by server or region.

## How it works
* **Daily check-in:** the extension uses the login session of your browser (no need to copy cookies) and checks for rewards when the browser starts and then every hour. If the check fails because of the network (for example, your VPN or proxy is not up yet right after the PC starts), it retries after 5 minutes (up to 6 times in a row) and then goes back to the hourly schedule.
* **Resin / stamina alerts:** for the selected games (Genshin Impact, HSR, ZZZ) you get a notification through your enabled messaging service(s) when the resource is within 15 points of its maximum (for example, `185/200` in Genshin, or `225/240` in HSR and ZZZ with their standard maximums). The threshold is calculated from the real maximum returned by the game. Repeat alerts are limited to once every 6 hours per game.
* **Daily reminders:** between 21:00 and 03:59 (PC local time), the extension reminds you if your daily commissions / daily activity are not finished yet. A reminder is sent at most once per HoYoLAB game day.
* **Error notifications:** on a problem (expired cookies, captcha, network error) a red "!" badge appears on the extension icon and a system notification is shown. If Telegram and/or Discord is configured, the message is also sent to the enabled service(s). A temporary `retcode=-1004` is retried once after 1 minute without an immediate error notification; if the retry fails, the usual error handling applies. Network errors are retried after 5 minutes, up to 6 times in a row. A new error is reported once, not every hour. If it is not fixed, you get one reminder per day (after 19:00 Moscow time, when the new HoYoLAB day starts). The badge disappears after a successful check. If system notifications do not show up, check that they are allowed for your browser in Windows settings (System -> Notifications).

## Important: running while the browser is closed
To let the extension check rewards even when all browser windows are closed, make sure background apps are allowed in your browser settings:
* **Chrome / Yandex Browser / Edge:** Settings -> **System** -> enable **Continue running background apps when the browser is closed**.

## If you got a ❌ or something does not work
* **"Cookies not found":** log in to **hoyolab.com** in this browser and press **Save and check** in the extension.
* `retcode=-100`: your HoYoLAB session has expired. Log in to hoyolab.com again (log out and back in if needed).
* **"Captcha required":** HoYoLAB asked for a verification. Check in manually on the game's daily check-in page on hoyolab.com.
* **"No character found":** your HoYoLAB account has no character in this game. Uncheck the game in the extension.
* **Other retcode:** open an issue and include the retcode, HoYoLAB may have changed its API.

## Updating the extension
Replace the files in the folder with the new version, open `chrome://extensions/` and click the circular arrow (**Reload**) on the extension card. Your settings are kept.

## Good to know
* **Unofficial project.** The author is not affiliated with HoYoverse / miHoYo / COGNOSPHERE. Game names belong to their owners.
* **Account risk.** Automating actions may violate HoYoverse's rules. The extension sends the same requests as the check-in button on the website, but nobody can give guarantees. Use it at your own risk; the author takes no responsibility.
* **What is sent where.** HoYoLAB cookies are read from your browser and used only for requests to `hoyolab.com`. The Telegram bot token, chat ID, and Discord webhook URL are stored locally in your browser (`chrome.storage`) and used only to send messages to their respective services (`api.telegram.org` and `discord.com`). These values are not encrypted, so protect your browser profile and do not share diagnostic exports containing extension storage. No data is sent to the extension author. The extension sends requests to HoYoverse services for check-ins and game data; when messaging notifications are enabled, notification messages are sent to the enabled Telegram and/or Discord service. You can verify this in the source code, which is small.
* **Unofficial APIs.** HoYoLAB may change its endpoints or parameters. Gachafeed may also change its public data format or availability. Either change may temporarily affect the related features until the extension is updated.
* **Install only from this repository.** The extension has access to cookies, so do not install copies or forks from untrusted sources.

## License

This project is licensed under the [MIT License](LICENSE).
