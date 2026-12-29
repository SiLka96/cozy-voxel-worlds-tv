# Cozy Voxel Worlds TV — Product Architecture & Commercial PRD (v1.0.0)

**App ID:** `com.cozyvoxel.worlds`  
**Version:** `1.0.0`  
**Support:** `support@cozyvoxel.tv`  
**Monetization Model:** Freemium (3 free worlds + 11 Pro worlds, subscription & regional Lifetime)  
**Ads & Tracking:** Zero ads, zero trackers, zero external runtime dependencies

---

## 1. Product Vision

**Cozy Voxel Worlds TV** transforms any Smart TV, streaming box, or home monitor into a living, calming voxel window. The app blends **100% original cozy voxel art**, gentle time-of-day lighting cycles, procedural 6-channel ambient audio, and thoughtful OLED burn-in protection.

### Core Values
- **Instant calm, zero sign-up:** launches straight into a live scene in under a second with no logins, accounts, or onboarding walls.
- **Quiet focus for the whole household:** ideal for relaxing, reading, studying, bedtime ambience, and evening wind-down.
- **Honest Lifetime unlock:** alongside affordable subscriptions, users can always choose a one-time purchase covering all updates.
- **100% local execution:** zero server and zero CDN expenses allow permanently sustainable pricing.

---

## 2. Original IP Charter (Zero Third-Party Trademarks)

This project follows strict IP hygiene:
- **Zero third-party trademarks:** code, UI, world names, audio, store metadata, documentation, and marketing materials contain no third-party trademarks or brand references.
- **100% original cozy voxel art style:** original palettes of warm obsidian, amber hearthlight, pastel sakura, deep ocean teal, and soft ambient glow.
- All textures, scenes, lighting, and particles are procedurally generated (Canvas / WebGL / local assets) with zero borrowed meshes or characters.
- All 6 audio channels (`fire`, `rain`, `wind`, `stream`, `waves`, `whitenoise`) are synthesized in real time via Web Audio API (or native platform engines) — zero music licensing risk.

---

## 3. Zero-Infrastructure Architecture ($0 Server / $0 CDN)

```
[Smart TV / TV Box / Browser]
   ├── Local 60 fps procedural renderer for 14 voxel worlds (Canvas / WebGL)
   ├── Procedural 6-channel audio mixer (Web Audio API)
   ├── Local persistence (localStorage: cozy_voxel_state_v1)
   └── Embedded LAN phone remote (Wi-Fi QR, port 3838 — local network only)
         ▲
         │ HTTP / SSE strictly within the home subnet
         ▼
[User's smartphone on the same Wi-Fi network]
```

- **No cloud database or backend:** state persists locally and syncs instantly with the phone remote through the built-in Node.js server (`defaultPort: 3838`).
- **Native billing bridges:** Android TV (Google Play Billing v7) and local web/desktop via guarded bridges (`window.AndroidBilling`) plus `/api/billing/*` fallback.
- **Entitlement protection:** direct mutation of `isPro` or `planId` through `applyStatePatch` is blocked with `403 BILLING_ENDPOINT_REQUIRED`.
- **Input hardening:** strict payload sanitization (strips `__proto__`, `constructor`, `prototype`), numeric clamps (`brightness` 20..100, `masterVolume` 0..100, channels 0..100), and enum validation.

---

## 4. Matrix of 14 Original Voxel Worlds

| # | World ID | Access | Name | Default Audio |
|---|----------|--------|------|---------------|
| 1 | `campfire-village` | **Free** | Cozy Campfire Village | `fire: 75, wind: 20` |
| 2 | `floating-waterfall` | **Free** | Floating Waterfall Island | `stream: 70, wind: 30` |
| 3 | `sakura-garden` | **Free** | Sakura Zen Garden | `stream: 55, wind: 25` |
| 4 | `night-rain-train` | Pro | Night Voxel Rain Train | `rain: 75, whitenoise: 20` |
| 5 | `coral-reef` | Pro | Underwater Coral Reef | `waves: 65, stream: 30` |
| 6 | `mountain-cabin` | Pro | Winter Mountain Cabin | `fire: 65, wind: 45` |
| 7 | `cyber-lofi-room` | Pro | Cyber-LoFi Rooftop Room | `rain: 70, whitenoise: 15` |
| 8 | `space-station` | Pro | Orbital Botanical Station | `whitenoise: 55, wind: 15` |
| 9 | `lighthouse-cove` | Pro | Misty Lighthouse Cove | `waves: 75, wind: 35` |
| 10 | `desert-oasis` | Pro | Starlit Desert Oasis | `fire: 50, wind: 35` |
| 11 | `autumn-windmill` | Pro | Autumn Windmill Valley | `wind: 45, stream: 50` |
| 12 | `crystal-cavern` | Pro | Glowing Crystal Cavern | `stream: 65, whitenoise: 15` |
| 13 | `cloud-observatory` | Pro | Brass Cloud Observatory | `wind: 55, whitenoise: 20` |
| 14 | `greenhouse-rain` | Pro | Botanical Rain Conservatory | `rain: 80, fire: 25` |

**Featured carousel (4):** `campfire-village`, `floating-waterfall`, `sakura-garden`, `night-rain-train`.  
**Quick scenes (5 + "All Worlds"):** `sakura-garden`, `mountain-cabin`, `cyber-lofi-room`, `coral-reef`, `space-station`.

### Free vs Pro Feature Matrix
| Feature | Free | Pro |
|---------|------|-----|
| Available worlds | 3 | 14 |
| Manual time of day (`morning`, `day`, `sunset`, `night`) | Yes | Yes |
| Automatic time of day (`auto`) | — | Yes |
| Default world ambience | Yes | Yes |
| Manual 6-channel audio mixer | — | Yes |
| Auto-rotation sequencer (`3 / 5 / 10 / 15 min`) | — | Yes |
| Sleep timer (`15 / 30 / 60 / 120 min`) | Yes | Yes |
| Clock widget (`off / minimal / card`, 12/24h) & OLED Pixel Orbit | Yes | Yes |
| Live preview of Pro worlds | 15 sec | Unlimited |

---

## 5. 10-Foot UX Funnel (TV Remote Navigation)

Design principle — **"calm living diorama without visual noise"**:
1. **Launch directly into a live scene:** opens immediately on `campfire-village` in `night` mode with a soft clock widget and subtle focus indicator.
2. **D-pad navigation (Arrows / OK / Back):** large high-contrast tiles, warm amber-gold focus ring, 5% overscan safe margins.
3. **15-second live demo (Live Preview):**
   - Selecting any of the 11 Pro worlds lets Free users tap "Preview 15s" (`startDemoWorldId`).
   - Plays the full-screen world and its native ambient mix with a quiet amber countdown badge.
   - After 15 seconds, smoothly returns to the previous Free world (or shows the Pro summary).
4. **Warm amber Pro styling:** calm gold badges with zero aggressive red pop-ups or dark patterns.
5. **Arithmetic Parental Gate:**
   - Before any billing call, adults confirm intent via a non-trivial arithmetic prompt (e.g. `18 + 27 = ?` or `7 × 8 + 9 = ?`, never `1 + 1`).
   - 4 shuffled answer choices tailored for TV D-pad selection.
6. **LAN Wi-Fi QR phone remote:** lets users adjust audio mixes, sleep timers, and worlds from their phone without interrupting the TV screen.

---

## 6. Regional Pricing & KPIs

### SKUs
- `cozy_pro_monthly` — monthly subscription: **$1.99 / mo** (global)
- `cozy_pro_yearly` — yearly subscription: **$9.99 / yr** (~$0.83/mo, **58% savings**, global)
- `cozy_pro_lifetime` — one-time purchase (regional, non-inverted relative to `$9.99/yr`):
  - **CIS & emerging markets (`cis`):** **$12.99**
  - **US / Global (`us`):** **$14.99**
  - **Europe (`eu`):** **€14.99**
  - **Tier-1 Plus (`plus`):** **$16.99**

### Target KPIs (First 90 Days)
| Metric | Target |
|--------|--------|
| Cold start to first frame & audio | < 1.2 sec |
| Steady frame rate on TV boxes | 60 fps (or smooth 30 fps low-power) |
| 15s demo engagement among active Free users | ≥ 38% |
| Free → Paid conversion (D30) | 4.5% – 7.0% |
| Lifetime share of revenue | 55% – 65% |
| Yearly share among subscriptions | ≥ 70% |
| D7 retention | ≥ 28% |
| Average evening session length | ≥ 45 minutes |
| Ad complaints / billing refunds | 0% ads, < 0.3% refund rate |
