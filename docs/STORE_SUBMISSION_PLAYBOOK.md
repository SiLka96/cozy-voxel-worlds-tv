# Cozy Voxel Worlds TV — Store Submission Playbook (v1.0.0)

**App ID:** `com.cozyvoxel.worlds`  
**Version:** `1.0.0` (versionCode `1`)  
**Canonical Owner / Repo:** `https://github.com/SiLka96/cozy-voxel-worlds-tv`  
**Live Web/PWA Portal:** `https://silka96.github.io/cozy-voxel-worlds-tv/`  
**SEO Landing Page:** `https://silka96.github.io/cozy-voxel-worlds-tv/about.html`  
**Install Guide:** `https://silka96.github.io/cozy-voxel-worlds-tv/install.html`  
**Privacy Policy:** `https://silka96.github.io/cozy-voxel-worlds-tv/privacy.html`  
**Terms of Service:** `https://silka96.github.io/cozy-voxel-worlds-tv/terms.html`  
**Support Contact:** `support@cozyvoxel.tv`

---

## 1. Global Pre-Submission Checks

1. **Zero Third-Party Trademarks:** Confirm all metadata, screenshots, descriptions, and release notes describe the visuals as *"100% original cozy voxel art style"*.
2. **Zero Ads & Zero Telemetry Declaration:** Mark **Contains Ads = No**, **Data Collected = None**, and **Third-Party Analytics = None** on every store questionnaire.
3. **1080p Store Screenshots Kit:** Located in `releases/store-kit/screenshots/`:
   - `01-cozy-campfire-village-10foot-ui-1920x1080.png`
   - `02-floating-waterfall-island-clock-1920x1080.png`
   - `03-night-rain-voxel-train-pro-mixer-1920x1080.png`
   - `04-sakura-zen-garden-sunset-1920x1080.png`
   - `05-cyber-lofi-room-oled-sleep-drawer-1920x1080.png`
   - `06-wifi-qr-phone-remote-showcase-1920x1080.png`
4. **Canonical SKU Pricing Table:**

| Product Name | SKU ID | Type | CIS / Emerging | US / Global | EU (EUR) | Tier-1 Plus (AU/CA/UK/CH) |
| --- | --- | --- | --- | --- | --- | --- |
| Cozy Pro Monthly | `cozy_pro_monthly` | Auto-renewing subscription | `$1.99/mo` | `$1.99/mo` | `€1.99/mo` | `$1.99/mo` |
| Cozy Pro Yearly | `cozy_pro_yearly` | Auto-renewing subscription (Save 58%) | `$9.99/yr` | `$9.99/yr` | `€9.99/yr` | `$9.99/yr` |
| Cozy Pro Lifetime | `cozy_pro_lifetime` | Non-consumable one-time | `$4.99` | `$5.99` | `€5.99` | `$6.99` |

5. **Standard Reviewer Notes (Parental Gate & Controls):**
   > *Cozy Voxel Worlds TV is an offline-capable ambient screensaver and soundscape mixer with 100% original voxel artwork, zero ads, and zero tracking. No account sign-in is required.*  
   > *Free tier includes 3 complete procedural worlds (Cozy Campfire Village, Floating Waterfall Island, Sakura Zen Garden), manual time-of-day switching, clock modes, OLED Pixel Orbit burn-in protection, brightness dimming, and sleep timer.*  
   > *Any Pro world can be previewed live for 15 seconds. Optional Cozy Pro purchases are protected by an arithmetic Parental Gate (e.g., `24 + 17 = ?`) selectable via TV D-pad or keyboard. Solve the prompt to open the store purchase sheet.*

---

## 2. Signing Keystore & Fingerprint Verification

Before uploading Android TV / Fire TV binaries, verify the release keystore signature and record SHA-256 / SHA-1 fingerprints in your password manager (never commit keystores or passwords to Git):

```bash
# Inspect keystore alias & fingerprints
keytool -list -v -keystore cozy-voxel-release.jks -alias cozyvoxel

# Verify signed APK signature
apksigner verify --print-certs CozyVoxelWorlds-tv-release-v1.0.0.apk

# Verify signed AAB integrity
jarsigner -verify -verbose -certs CozyVoxelWorlds-tv-release-v1.0.0.aab
```

Checklist:
- [ ] `CN` and alias match production release certificate (not debug keystore).
- [ ] SHA-256 fingerprint matches Google Play App Signing / Amazon Appstore record.
- [ ] APK and AAB versionName (`1.0.0`) and versionCode (`1`) match tag `v1.0.0`.

---

## 3. Google Play Console (Android TV & Google TV)

- **Artifact:** `CozyVoxelWorlds-tv-release-v1.0.0.aab`
- **Track:** Internal Testing → Closed Testing → Production (Android TV track enabled)
- **Category:** Lifestyle / Personalization
- **Required TV Assets:**
  - App Icon: `512×512 PNG`
  - TV Banner: `320×180 PNG` (`android-tv-banner-320x180.png`)
  - Screenshots: At least 4–6 `1920×1080` TV screenshots from `releases/store-kit/screenshots/`
- **In-App Products & Subscriptions:**
  - Create subscriptions: `cozy_pro_monthly` (`$1.99/mo`) and `cozy_pro_yearly` (`$9.99/yr`)
  - Create one-time product: `cozy_pro_lifetime` (`$4.99–$6.99` regional tiers)
- **App Access & Content Rating:**
  - No login required.
  - IARC questionnaire: Everyone / PEGI 3 (no violence, no user-generated content, no location sharing).
  - Data Safety form: **No data collected**, **No data shared**.
- **TV Quality Checks:**
  - Leanback launcher activity declared and reachable with D-pad only.
  - Native `DreamService` screensaver registered and selectable under Ambient Mode / Screen saver.
  - Back button exits drawers/modals cleanly before exiting app.

---

## 4. Amazon Appstore (Fire TV)

- **Artifact:** `CozyVoxelWorlds-tv-release-v1.0.0.apk`
- **Device Targeting:** Fire TV Stick, Fire TV Cube, Fire TV Edition Smart TVs
- **Required Assets:**
  - Small Icon: `114×114 PNG`, Large Icon: `512×512 PNG`
  - TV Background Image: `1920×1080 PNG`
  - Screenshots: 6 `1920×1080` screenshots from `releases/store-kit/screenshots/`
- **In-App Purchasing (IAP):**
  - Mirror SKUs: `cozy_pro_monthly`, `cozy_pro_yearly`, `cozy_pro_lifetime` with regional pricing.
- **Fire TV Compliance Notes:**
  - Verify D-pad Up/Down/Left/Right, Select, and Back/Menu button behavior on Fire TV remote.
  - Confirm app does not crash or stall when offline.
  - Include Parental Gate explanation in reviewer instructions.

---

## 5. Samsung Seller Office (Tizen Smart TV)

- **Artifact:** `CozyVoxelWorlds-tizen-v1.0.0.wgt`
- **Certificate:** Signed with official Samsung Tizen Distributor & Author certificates.
- **Required Assets:**
  - App Icon (`117×117 PNG` packaged in `.wgt`) + store tile graphics
  - 4–6 `1920×1080` screenshots
- **Pre-Test Verification:**
  - Test `tizen install` and remote key handling (`RETURN` = `10009`, arrow keys, `ENTER`).
  - Verify WebAudio initializes cleanly after first user remote press.
  - Confirm OLED Pixel Orbit and sleep timer operate smoothly over extended idle sessions.
- **Submission Note:** List `https://silka96.github.io/cozy-voxel-worlds-tv/privacy.html` as the Privacy Policy URL.

---

## 6. LG Seller Lounge (webOS Smart TV)

- **Artifact:** `CozyVoxelWorlds-webos-v1.0.0.ipk`
- **App ID:** `com.cozyvoxel.worlds` (must match `platforms/webos/appinfo.json`)
- **Required Assets:**
  - `icon.png` (`80×80 PNG`) and `largeIcon.png` (`130×130 PNG`)
  - 4–6 `1920×1080` screenshots
- **QA Checks before Uploading:**
  - Validate with `ares-install` and `ares-launch` on real hardware or webOS Simulator.
  - Confirm Magic Remote pointer AND standard D-pad keys both work smoothly.
  - Confirm Back button (`461`) closes active overlays first.

---

## 7. Roku Developer Portal (Channel & Screensaver)

- **Artifact:** `CozyVoxelWorlds-roku-v1.0.0.zip` (BrightScript / SceneGraph)
- **Channel Type:** Public Channel (with Screensaver entry point)
- **Required Assets:**
  - FHD Poster: `1080×720` (`platforms/roku/images/roku-poster-fhd-1080x720.png`)
  - HD Poster: `540×405` (`platforms/roku/images/roku-poster-hd-540x405.png`)
  - FHD Splash: `1920×1080` (`platforms/roku/images/roku-splash-fhd-1920x1080.png`)
  - Channel screenshots (`1920×1080`)
- **Roku Billing & Certification:**
  - Link In-Channel Products (`cozy_pro_monthly`, `cozy_pro_yearly`, `cozy_pro_lifetime`) in Roku Pay if monetizing directly on Roku.
  - Run **Static Analysis** in Developer Portal and confirm zero errors.
  - Verify deep-linking test cases and screensaver exit responsiveness on any remote key.

---

## 8. Apple App Store Connect (tvOS)

- **Artifact:** `CozyVoxelWorlds-tvos-v1.0.0.zip` (XcodeGen + SwiftUI + StoreKit 2)
- **Build Steps on macOS:**
  1. Unzip archive and run `xcodegen generate`.
  2. Open `CozyVoxelWorldsTV.xcodeproj`, select your Apple Developer Team and automatic signing.
  3. Archive (`Product → Archive`) and upload via Xcode Organizer / Transporter to App Store Connect.
- **Required tvOS Assets:**
  - Layered Parallax App Icon (`1280×768` Top Shelf / App Icon stack)
  - `1920×1080` tvOS screenshots (or `3840×2160` 4K)
- **StoreKit 2 Products:**
  - Subscription Group `Cozy Pro`: `cozy_pro_monthly` (`$1.99/mo`), `cozy_pro_yearly` (`$9.99/yr`)
  - Non-Consumable: `cozy_pro_lifetime` (`$4.99–$6.99` price tier)
- **App Privacy & Review:**
  - App Privacy label: **Data Not Collected**.
  - Include **Restore Purchases** visibility note and arithmetic **Parental Gate** explanation in App Review Information.
