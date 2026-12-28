# Cozy Voxel Worlds TV v1.0.0

**Идентификатор пакета:** `com.cozyvoxel.worlds`  
**Категория:** Уютные живые заставки / Ambient Screensaver для Smart TV  
**Стиль:** 100% оригинальный уютный воксельный арт (zero third-party trademarks)  
**Модель:** Без рекламы (zero ads) · Zero external runtime dependencies · $0 серверных затрат

Cozy Voxel Worlds TV превращает любой телевизор в живую изометрическую воксельную диораму с генеративным WebAudio-звуком, часами, ночником, защитой OLED от выгорания и мобильным Wi-Fi QR-пультом. Все 14 миров рендерятся процедурно в реальном времени прямо на устройстве — никаких тяжелых видеофайлов, облачных бэкендов и подписок на CDN.

- **Web/PWA (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/
- **SEO Landing & Downloads (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/about.html
- **Install & Sideload Guide (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/install.html
- **Privacy Policy:** https://silka96.github.io/cozy-voxel-worlds-tv/privacy.html
- **Terms of Service:** https://silka96.github.io/cozy-voxel-worlds-tv/terms.html
- **Релизы (APK / AAB / WGT / IPK / Roku / tvOS):** https://github.com/SiLka96/cozy-voxel-worlds-tv/releases/tag/v1.0.0

---

## Быстрый старт

Требования: **Node.js >= 18** (для запуска сервера, упаковки и тестов) и **Python 3.12 + Pillow** (для генерации store-ассетов и релизных архивов).

```bash
# 1. Запуск локального ТВ-сервера и Wi-Fi пульта (порт 3838)
npm start

# 2. Полная сборка ассетов, платформ и релизных архивов
npm run build

# 3. Запуск автоматического QA & Security тест-раннера
npm test
```

После `npm start` в консоли появятся адреса:
- **Экран ТВ:** `http://localhost:3838/`
- **Мобильный Wi-Fi пульт:** `http://<LAN-IP>:3838/remote`
- **Режим заставки (Screensaver):** `http://localhost:3838/#screensaver`

---

## 14 процедурных воксельных миров

| # | ID мира | Название | Тариф | Атмосфера по умолчанию |
|---|---------|----------|-------|------------------------|
| 1 | `campfire-village` | Уютная деревня у костра | **Free** | Костёр, ветер |
| 2 | `floating-waterfall` | Парящий остров с водопадом | **Free** | Ручей, ветер |
| 3 | `sakura-garden` | Японский сад с сакурой | **Free** | Ручей, ветер |
| 4 | `night-rain-train` | Ночной воксельный поезд под дождём | Pro | Дождь, белый шум |
| 5 | `coral-reef` | Подводный коралловый риф | Pro | Волны, ручей |
| 6 | `mountain-cabin` | Зимняя хижина в горах | Pro | Костёр, ветер |
| 7 | `cyber-lofi-room` | Кибер-лоуфай комната | Pro | Дождь, белый шум |
| 8 | `space-station` | Космическая станция | Pro | Белый шум, ветер |
| 9 | `lighthouse-cove` | Маяк в туманной бухте | Pro | Волны, ветер |
| 10 | `desert-oasis` | Звёздный оазис в пустыне | Pro | Костёр, ветер |
| 11 | `autumn-windmill` | Осенняя мельница в долине | Pro | Ветер, ручей |
| 12 | `crystal-cavern` | Кристальная подземная река | Pro | Ручей, белый шум |
| 13 | `cloud-observatory` | Облачная обсерватория | Pro | Ветер, белый шум |
| 14 | `greenhouse-rain` | Дождливая оранжерея | Pro | Дождь, костёр |

---

## Управление 10-foot TV UI

- **D-Pad (`▲▼◀▶`)** — навигация по плиткам сцен, вкладкам, ползункам и кнопкам.
- **OK / Enter** — выбор сцены, активация элемента, показ меню из скрытого режима.
- **Back / Escape** — закрытие модального окна / ящика / скрытие интерфейса; повторное нажатие выходит из приложения.
- **Samsung Tizen Back:** `keyCode 10009`
- **LG webOS Back:** `keyCode 461`
- **Вкладки выдвижного меню (Drawer):**
  1. **Коллекция (14)** — полный каталог миров, статус Free / Pro и авто-смена сцен (`3/5/10/15 мин`).
  2. **Микшер звуков** — общая громкость, Mute и 6 независимых WebAudio-каналов (`fire`, `rain`, `wind`, `stream`, `waves`, `whitenoise`).
  3. **Настройки ТВ** — таймер сна (`15/30/60/120 мин`), время суток (`morning`, `day`, `sunset`, `night`, `auto`), часы (`off`/`minimal`/`card`, 24ч/12ч), ночник (яркость), сдвиг OLED, язык (`RU`/`EN`), регион цен и управление Pro.

---

## Мобильный Wi-Fi QR-пульт и API

ТВ-приложение генерирует автономный SVG QR-код (`public/qr.js`, без внешних сервисов) со ссылкой `http://<LAN-IP>:3838/remote`. Телефон в той же Wi-Fi сети синхронизируется с телевизором в реальном времени по Server-Sent Events (SSE).

| Метод и путь | Назначение |
|--------------|------------|
| `GET /api/info` | Метаданные приложения (`appId`, `version`, `port`, `lanIp`, `remoteUrl`) |
| `GET /api/state` | Текущее состояние ТВ, звука, таймера сна и статуса Pro |
| `GET /api/events` | Поток SSE (`event: state`) с мгновенными обновлениями |
| `POST /api/state` | Валидированный патч состояния (серверная проверка Pro-гейтинга, защита от `isPro`-спуфинга и prototype pollution) |
| `POST /api/billing/challenge` | Генерация арифметической задачи Parental Gate |
| `POST /api/billing/unlock` | Проверка Parental Gate / нативного чека и разблокировка Pro |
| `POST /api/billing/restore` | Восстановление покупок |
| `POST /api/billing/reset` | Сброс локального статуса в Free (для QA/тестирования) |

Защита HTTP-сервера: заголовки `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, строгий `Content-Security-Policy`, лимит тела запроса `16 КБ` (`413`), защита от path traversal и очистки `__proto__`/`constructor`/`prototype`.

---

## Монетизация и региональные цены

- **15-секундное живое демо:** любой пользователь Free может включить полноэкранное превью любого Pro-мира и звука на 15 секунд перед покупкой.
- **Parental Gate:** локальная покупка и веб-разблокировка защищены одноразовым арифметическим заданием с 4 вариантами ответа.
- **Тарифы:**
  - **Месяц (`cozy_pro_monthly`):** `$1.99 / мес`
  - **Год (`cozy_pro_yearly`):** `$9.99 / год` (экономия 58%)
  - **Навсегда (`cozy_pro_lifetime`, неинвертированная цена относительно `$9.99/год`):**
    - СНГ и развивающиеся рынки: **`$12.99`**
    - США / Глобальный: **`$14.99`**
    - Европа (EUR): **`€14.99`**
    - Tier-1 Plus (AU/CA/UK/CH): **`$16.99`**

---

## Мультиплатформенные релизные артефакты (`releases/`)

| Файл | Платформа |
|------|-----------|
| `CozyVoxelWorlds-tv-release-1.0.0.apk` | Android TV / Google TV / Fire TV (подписанный релизный APK) |
| `CozyVoxelWorlds-tv-playstore-1.0.0.aab` | Google Play Console (подписанный App Bundle) |
| `CozyVoxelWorlds-1.0.0.wgt` | Samsung Tizen Smart TV (ZIP/WGT пакет) |
| `com.cozyvoxel.worlds_1.0.0_all.ipk` | LG webOS Smart TV (Debian `ar`/IPK пакет) |
| `cozy-voxel-worlds-roku-channel-v1.0.0.zip` | Roku Channel (BrightScript + manifest) |
| `cozy-voxel-worlds-roku-screensaver-v1.0.0.zip` | Roku Screensaver (`RunScreenSaver`) |
| `cozy-voxel-worlds-android-tv-project-v1.0.0.zip` | Android TV / Google TV / Fire TV (Gradle, `LEANBACK_LAUNCHER`, `CozyVoxelDreamService`, `LocalRemoteServer.kt`, `BillingBridge.kt` с `billing-ktx:7.1.1`) |
| `cozy-voxel-worlds-tvos-project-v1.0.0.zip` | Apple tvOS (SwiftUI + StoreKit 2) |
| `cozy-voxel-worlds-web-pwa-v1.0.0.zip` | Web / PWA версия |
| `cozy-voxel-worlds-store-kit-v1.0.0.zip` | Полный набор иконок, баннеров и 6 скриншотов `1920×1080` |
| `SHA256SUMS.txt` | Контрольные суммы SHA-256 всех артефактов |

---

## Документация и правовые страницы

- [Product Architecture & PRD](docs/PRODUCT_ARCHITECTURE_PRD.md)
- [ASO Store Listings (6 языков)](docs/ASO_STORE_LISTINGS_6_LANGS.md)
- [Store Publication Checklist](docs/STORE_PUBLICATION_CHECKLIST.md)
- [Store Submission Playbook](docs/STORE_SUBMISSION_PLAYBOOK.md)
- [SMM Launch Playbook](docs/SMM_LAUNCH_PLAYBOOK.md)
- [Политика конфиденциальности (Privacy Policy)](public/privacy.html)
- [Условия использования (Terms of Service)](public/terms.html)
