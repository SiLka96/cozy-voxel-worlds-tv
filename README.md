# Cozy Voxel Worlds TV v1.0.0

**Package ID:** `com.cozyvoxel.worlds`  
**Category:** Cozy Ambient Screensaver & Living Dioramas for Smart TV  
**Art Style:** 100% original cozy voxel art (zero third-party trademarks)  
**Model:** Zero ads · Zero external runtime dependencies · $0 server costs

Cozy Voxel Worlds TV turns any television into a living isometric voxel diorama with generative WebAudio ambience, a clock widget, night-light dimmer, OLED burn-in protection, and a local Wi-Fi QR phone remote. All 14 worlds render procedurally in real time directly on your device — no heavy video files, no cloud backends, and no CDN bills.

- **Web/PWA (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/
- **SEO Landing & Downloads (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/about.html
- **Install & Sideload Guide (Live):** https://silka96.github.io/cozy-voxel-worlds-tv/install.html
- **Privacy Policy:** https://silka96.github.io/cozy-voxel-worlds-tv/privacy.html
- **Terms of Service:** https://silka96.github.io/cozy-voxel-worlds-tv/terms.html
- **Releases (APK / AAB / WGT / IPK / Roku / PWA):** https://github.com/SiLka96/cozy-voxel-worlds-tv/releases/tag/v1.0.0

---

## Quick Start

Requirements: **Node.js >= 18** (for the local server, packaging, and tests) and **Python 3.12 + Pillow** (for generating store assets and release archives).

```bash
# 1. Start the local TV server and Wi-Fi phone remote (port 3838)
npm start

# 2. Build all store assets, platform bundles, and release archives
npm run build

# 3. Run the automated QA & Security verification suite
npm test
```

After running `npm start`, the console prints:
- **TV Display:** `http://localhost:3838/`
- **Mobile Wi-Fi Remote:** `http://<LAN-IP>:3838/remote`
- **Screensaver Mode:** `http://localhost:3838/#screensaver`

---

## 14 Procedural Voxel Worlds

| # | World ID | Name | Tier | Default Ambience |
|---|----------|------|------|------------------|
| 1 | `campfire-village` | Cozy Campfire Village | **Free** | Fire, wind |
| 2 | `floating-waterfall` | Floating Waterfall Island | **Free** | Stream, wind |
| 3 | `sakura-garden` | Sakura Zen Garden | **Free** | Stream, wind |
| 4 | `night-rain-train` | Night Voxel Rain Train | Pro | Rain, white noise |
| 5 | `coral-reef` | Underwater Coral Reef | Pro | Waves, stream |
| 6 | `mountain-cabin` | Winter Mountain Cabin | Pro | Fire, wind |
| 7 | `cyber-lofi-room` | Cyber-LoFi Rooftop Room | Pro | Rain, white noise |
| 8 | `space-station` | Orbital Botanical Station | Pro | White noise, wind |
| 9 | `lighthouse-cove` | Misty Lighthouse Cove | Pro | Waves, wind |
| 10 | `desert-oasis` | Starlit Desert Oasis | Pro | Fire, wind |
| 11 | `autumn-windmill` | Autumn Windmill Valley | Pro | Wind, stream |
| 12 | `crystal-cavern` | Glowing Crystal Cavern | Pro | Stream, white noise |
| 13 | `cloud-observatory` | Brass Cloud Observatory | Pro | Wind, white noise |
| 14 | `greenhouse-rain` | Botanical Rain Conservatory | Pro | Rain, fire |

---

## 10-Foot TV UI Controls

- **D-Pad (`▲▼◀▶`)** — navigate scene tiles, tabs, sliders, and buttons.
- **OK / Enter** — select a world, activate a control, or reveal the HUD when hidden.
- **Back / Escape** — close open modals or drawers, hide the UI, or exit on repeated press.
- **Samsung Tizen Back:** `keyCode 10009`
- **LG webOS Back:** `keyCode 461`
- **Drawer Tabs:**
  1. **Collection (14)** — full world catalog, Free / Pro badges, and auto-rotation sequencer (`3/5/10/15 min`).
  2. **Sound Mixer** — master volume, Mute, and 6 independent WebAudio channels (`fire`, `rain`, `wind`, `stream`, `waves`, `whitenoise`).
  3. **TV Settings** — sleep timer (`15/30/60/120 min`), time of day (`morning`, `day`, `sunset`, `night`, `auto`), clock widget (`off`/`minimal`/`card`, 24h/12h), night-light brightness, OLED pixel orbit, language (`EN`/`RU`), pricing region, and Pro management.

---

## Local Wi-Fi QR Phone Remote & API

The TV app generates an offline SVG QR code (`public/qr.js`, zero external services) linking to `http://<LAN-IP>:3838/remote`. Any phone on the same Wi-Fi network syncs in real time over Server-Sent Events (SSE).

| Method & Path | Purpose |
|---------------|---------|
| `GET /api/info` | App metadata (`appId`, `version`, `port`, `lanIp`, `remoteUrl`) |
| `GET /api/state` | Current TV state, mixer levels, sleep timer, and Pro status |
| `GET /api/events` | SSE stream (`event: state`) with instant live updates |
| `POST /api/state` | Validated state patch (server-side Pro gating, `isPro` spoof protection, prototype-pollution guards) |
| `POST /api/billing/challenge` | Generates an arithmetic Parental Gate challenge |
| `POST /api/billing/unlock` | Verifies Parental Gate / native receipt and unlocks Pro |
| `POST /api/billing/restore` | Restores purchases |
| `POST /api/billing/reset` | Resets local entitlement back to Free (for QA/testing) |

HTTP server hardening: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, strict `Content-Security-Policy`, `16 KB` request body limit (`413`), path traversal prevention, and stripping of `__proto__`/`constructor`/`prototype`.

---

## Monetization & Regional Pricing

- **15-Second Live Demo:** any Free user can preview any Pro world and its ambience fullscreen for 15 seconds before deciding.
- **Parental Gate:** local checkout and web unlocks are protected by a one-time arithmetic challenge with 4 choices.
- **Plans:**
  - **Monthly (`cozy_pro_monthly`):** `$1.99 / mo`
  - **Yearly (`cozy_pro_yearly`):** `$9.99 / yr` (save 58%)
  - **Lifetime (`cozy_pro_lifetime`, non-inverted relative to `$9.99/yr`):**
    - CIS & emerging markets: **`$12.99`**
    - US / Global: **`$14.99`**
    - Europe (EUR): **`€14.99`**
    - Tier-1 Plus (AU/CA/UK/CH): **`$16.99`**

---

## Multi-Platform Release Artifacts (`releases/`)

| File | Platform |
|------|----------|
| `CozyVoxelWorlds-tv-release-1.0.0.apk` | Android TV / Google TV / Fire TV (signed release APK) |
| `CozyVoxelWorlds-tv-playstore-1.0.0.aab` | Google Play Console (signed App Bundle) |
| `CozyVoxelWorlds-1.0.0.wgt` | Samsung Tizen Smart TV (signed WGT package) |
| `com.cozyvoxel.worlds_1.0.0_all.ipk` | LG webOS Smart TV (Debian `ar`/IPK package) |
| `cozy-voxel-worlds-roku-channel-v1.0.0.zip` | Roku Channel (BrightScript + manifest) |
| `cozy-voxel-worlds-roku-screensaver-v1.0.0.zip` | Roku Screensaver (`RunScreenSaver`) |
| `cozy-voxel-worlds-android-tv-project-v1.0.0.zip` | Android TV / Google TV / Fire TV native project (Gradle, `LEANBACK_LAUNCHER`, `CozyVoxelDreamService`, `LocalRemoteServer.kt`, `BillingBridge.kt` with `billing-ktx:7.1.1`) |
| `cozy-voxel-worlds-web-pwa-v1.0.0.zip` | Web / PWA self-hosted bundle |
| `cozy-voxel-worlds-store-kit-v1.0.0.zip` | Full store icon set, banners, and 6 screenshots (`1920×1080`) |
| `SHA256SUMS.txt` | SHA-256 checksums for all release artifacts |

---

## Documentation & Legal Pages

- [Product Architecture & PRD](docs/PRODUCT_ARCHITECTURE_PRD.md)
- [ASO Store Listings (6 locales)](docs/ASO_STORE_LISTINGS_6_LANGS.md)
- [Store Publication Checklist](docs/STORE_PUBLICATION_CHECKLIST.md)
- [Store Submission Playbook](docs/STORE_SUBMISSION_PLAYBOOK.md)
- [SMM Launch Playbook](docs/SMM_LAUNCH_PLAYBOOK.md)
- [Privacy Policy](public/privacy.html)
- [Terms of Service](public/terms.html)
