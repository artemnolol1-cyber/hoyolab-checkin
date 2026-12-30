# Changelog

All notable changes to HoYoLAB Auto Check-In are documented here.

## [2.8.0] - 2026-12-30

### Added
- Promo-code tracking for **Honkai Impact 3rd**.
- Gachafeed as the promo-code data source for Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Petit Planet, and Honkai Impact 3rd.

### Improved
- Added a one-time, per-game silent migration that merges Gachafeed's active codes with existing local history without notifying about old codes.
- Preserved existing pending notification retries during source migration.
- Updated reward parsing for Gachafeed's comma-separated reward format and optional reward data.
- Added a 15-second timeout and response validation for Gachafeed requests.

### Изменено
- Источник промокодов для Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Petit Planet и Honkai Impact 3rd заменён на Gachafeed.
- Добавлено отслеживание промокодов для Honkai Impact 3rd.
- Добавлена однократная тихая синхронизация истории отдельно для каждой игры без уведомлений о старых кодах.
- Существующая очередь ожидающих уведомлений сохраняется при смене источника.
- Обновлена обработка наград Gachafeed, включая необязательные данные и разделение списка наград.
- Добавлены таймаут в 15 секунд и проверка структуры ответов Gachafeed.

## [2.5.1] - 2026-12-26

### Fixed
- Added a delayed retry for temporary `retcode=-1004` responses to avoid sending a premature error notification.

### Improved
- Increased the resin/stamina/energy notification threshold from 10 to 15 points below the resource maximum.
- Kept the existing 6-hour cooldown between resource alerts for each game.

### Исправлено
- Добавлена отложенная повторная попытка при временном `retcode=-1004`, чтобы не отправлять преждевременное уведомление об ошибке.

### Улучшено
- Порог уведомлений о смоле, выносливости и энергии увеличен с 10 до 15 единиц до максимума ресурса.
- Сохранён прежний 6-часовой интервал между уведомлениями о ресурсах для каждой игры.

## [2.5.0] - 2026-12-26

### Added
- Automatic daily check-ins for **Petit Planet** and **Tears of Themis**.
- **Discord webhook notifications** for check-in results, errors, resin/energy alerts, and daily reminders.
- Independent Telegram and Discord notification toggles and connection test buttons.
- A compact, collapsible game selector with a selected-games summary.

### Improved
- Updated the interface to support six HoYoverse games.
- Improved notification settings while preserving existing Telegram configurations.
- Avoided logging request exceptions that could expose Telegram bot tokens or Discord webhook URLs.

## [2.4.1] - 2026-12-26

First public release.

### Added
- Automatic daily check-ins for supported HoYoverse games.
- Telegram notifications for successful check-ins and errors.
- Alerts when Resin or Energy is nearly full.
- Reminders about incomplete daily tasks.
- Browser notifications for check-in issues.
- Automatic retries for temporary failures.

### Добавлено
- Автоматические ежедневные отметки в поддерживаемых играх HoYoverse.
- Уведомления в Telegram об успешных отметках и ошибках.
- Уведомления о почти заполненной смоле или энергии.
- Напоминания о невыполненных ежедневных заданиях.
- Системные уведомления браузера о проблемах с отметками.
- Автоматические повторные попытки при временных ошибках.
