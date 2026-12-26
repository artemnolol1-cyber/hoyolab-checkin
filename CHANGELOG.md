# Changelog

All notable changes to HoYoLAB Auto Check-In are documented here.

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
