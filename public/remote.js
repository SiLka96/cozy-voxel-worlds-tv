(function () {
  'use strict';

  const Shared = window.CozyShared;
  const Billing = window.CozyBilling;

  let state = Shared.createDefaultState();
  let selectedSkuId = Shared.SKU_IDS.LIFETIME;
  let pendingLockedWorldId = null;
  let activeChallenge = null;
  let toastTimer = null;
  let demoInterval = null;
  let sleepInterval = null;
  let eventSource = null;

  const throttleTimers = new Map();
  const pendingPatches = {};

  const I18N = {
    ru: {
      connected: 'Подключено',
      reconnecting: 'Подключение…',
      offline: 'Оффлайн',
      nowPlaying: 'Сейчас на ТВ',
      brightness: 'Яркость ночника',
      mixerTitle: 'Аудио-микшер',
      soundOn: 'Звук вкл',
      soundOff: 'Без звука',
      masterVolume: 'Общая громкость',
      mixerLockTitle: 'Микшер 6 звуков доступен в Pro',
      mixerLockDesc: 'Смешивайте костёр, дождь, ветер, ручей, волны и белый шум.',
      unlockPro: 'Открыть Pro',
      worldsTitle: 'Миры (14)',
      worldsHint: '3 бесплатно · 11 Pro',
      freeBadge: 'FREE',
      proBadge: 'PRO',
      timeTitle: 'Время суток',
      sleepTitle: 'Таймер сна',
      sleepOff: 'Выкл',
      displayTitle: 'Экран и часы',
      clockMode: 'Режим часов',
      clockOff: 'Выкл',
      clockMinimal: 'Минимум',
      clockCard: 'Карточка',
      oledLabel: 'OLED Pixel Orbit',
      oledSub: 'Незаметное смещение для защиты матрицы',
      demoBannerPrefix: 'Демо на ТВ',
      stop: 'Стоп',
      demoBtn: '▶ 15с демо на ТВ',
      proTitle: 'Все 14 воксельных миров',
      proSub: 'Без рекламы, без подвохов — один пульт для всей семьи.',
      continueGate: 'Продолжить',
      gateEyebrow: 'Проверка для взрослых',
      gateError: 'Неверный ответ. Попробуйте новый пример.',
      gateBack: '← Назад к тарифам',
      gateRefresh: 'Другой пример',
      activePro: 'Cozy Pro активен',
      resetFree: 'Сбросить в Free',
      proUnlockedToast: 'Cozy Pro открыт! Все 14 миров доступны.',
      demoStartedToast: 'Демо запущено на ТВ (15 секунд)',
      resetToast: 'Возвращён бесплатный режим',
      syncErrorToast: 'Нет связи с ТВ-сервером',
      perks: [
        'Все 14 уютных миров',
        '6-канальный аудио-микшер',
        'Авто-цикл день / ночь',
        'Без рекламы и трекеров'
      ]
    },
    en: {
      connected: 'Connected',
      reconnecting: 'Reconnecting…',
      offline: 'Offline',
      nowPlaying: 'Now on TV',
      brightness: 'Nightlight Brightness',
      mixerTitle: 'Ambient Sound Mixer',
      soundOn: 'Sound On',
      soundOff: 'Muted',
      masterVolume: 'Master Volume',
      mixerLockTitle: '6-Channel Mixer is a Pro Feature',
      mixerLockDesc: 'Layer campfire, rain, wind, stream, waves & white noise freely.',
      unlockPro: 'Unlock Pro',
      worldsTitle: 'Worlds (14)',
      worldsHint: '3 free · 11 Pro',
      freeBadge: 'FREE',
      proBadge: 'PRO',
      timeTitle: 'Time of Day',
      sleepTitle: 'Sleep Timer',
      sleepOff: 'Off',
      displayTitle: 'Display & Clock',
      clockMode: 'Clock Mode',
      clockOff: 'Off',
      clockMinimal: 'Minimal',
      clockCard: 'Card',
      oledLabel: 'OLED Pixel Orbit',
      oledSub: 'Subtle pixel shifting to protect OLED panels',
      demoBannerPrefix: 'TV Demo',
      stop: 'Stop',
      demoBtn: '▶ 15s TV Demo',
      proTitle: 'All 14 Cozy Voxel Worlds',
      proSub: 'Zero ads, zero trackers — one remote for the whole room.',
      continueGate: 'Continue',
      gateEyebrow: 'Parental Gate Verification',
      gateError: 'Incorrect answer. Please try a new problem.',
      gateBack: '← Back to plans',
      gateRefresh: 'New problem',
      activePro: 'Cozy Pro Active',
      resetFree: 'Reset to Free',
      proUnlockedToast: 'Cozy Pro unlocked! All 14 worlds ready.',
      demoStartedToast: '15s live demo started on TV',
      resetToast: 'Switched back to Free tier',
      syncErrorToast: 'Unable to reach TV server',
      perks: [
        'All 14 cozy worlds',
        '6-channel sound mixer',
        'Auto day / night cycle',
        'Zero ads & zero trackers'
      ]
    }
  };

  function tr() {
    return I18N[state.lang === 'en' ? 'en' : 'ru'];
  }

  function $(id) {
    return document.getElementById(id);
  }

  function worldName(world) {
    return state.lang === 'en' ? world.nameEn : world.nameRu;
  }

  function worldSub(world) {
    return state.lang === 'en' ? world.subtitleEn : world.subtitleRu;
  }

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2600);
  }

  function setConnectionState(mode) {
    const el = $('connStatus');
    const label = $('connLabel');
    if (!el || !label) return;
    el.dataset.state = mode;
    const t = tr();
    if (mode === 'connected') label.textContent = t.connected;
    else if (mode === 'offline') label.textContent = t.offline;
    else label.textContent = t.reconnecting;
  }

  async function postState(patch) {
    try {
      const res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (data && data.state) {
        state = data.state;
        render();
      }
      if (!res.ok) {
        if (data && data.error === 'PRO_REQUIRED') {
          if (data.gatedFeature === 'world' && data.targetWorldId) {
            openLockedWorldSheet(data.targetWorldId);
          } else {
            openProSheet();
          }
        }
        return { ok: false, data: data };
      }
      return { ok: true, data: data };
    } catch (_err) {
      setConnectionState('offline');
      showToast(tr().syncErrorToast);
      return { ok: false };
    }
  }

  function sendThrottledPatch(key, patch, delayMs) {
    const wait = typeof delayMs === 'number' ? delayMs : 60;
    if (patch.sounds) {
      pendingPatches[key] = Object.assign({}, pendingPatches[key] || {}, patch, {
        sounds: Object.assign({}, (pendingPatches[key] && pendingPatches[key].sounds) || {}, patch.sounds)
      });
    } else {
      pendingPatches[key] = Object.assign({}, pendingPatches[key] || {}, patch);
    }

    if (throttleTimers.has(key)) return;
    const timer = setTimeout(function () {
      throttleTimers.delete(key);
      const nextPatch = pendingPatches[key];
      delete pendingPatches[key];
      if (nextPatch) {
        postState(nextPatch);
      }
    }, wait);
    throttleTimers.set(key, timer);
  }

  function renderMixerChannels() {
    const container = $('mixerChannels');
    container.innerHTML = '';
    const isPro = Boolean(state.isPro);

    Shared.SOUND_CHANNELS.forEach(function (ch) {
      const val = state.sounds && typeof state.sounds[ch.id] === 'number' ? state.sounds[ch.id] : 0;
      const row = document.createElement('div');
      row.className = 'channel-row' + (isPro ? '' : ' locked');

      const header = document.createElement('div');
      header.className = 'slider-header';

      const labelWrap = document.createElement('div');
      labelWrap.className = 'channel-label-wrap';

      const dot = document.createElement('span');
      dot.className = 'channel-dot';
      dot.style.background = ch.color;

      const label = document.createElement('label');
      label.setAttribute('for', 'ch_' + ch.id);
      label.textContent = state.lang === 'en' ? ch.labelEn : ch.labelRu;

      labelWrap.appendChild(dot);
      labelWrap.appendChild(label);

      const valueEl = document.createElement('span');
      valueEl.className = 'slider-value';
      valueEl.id = 'ch_val_' + ch.id;
      valueEl.textContent = val + '%';

      header.appendChild(labelWrap);
      header.appendChild(valueEl);

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = 'ch_' + ch.id;
      slider.className = 'gold-slider';
      slider.min = '0';
      slider.max = '100';
      slider.step = '1';
      slider.value = String(val);
      slider.disabled = !isPro;

      slider.addEventListener('input', function () {
        const nextVal = Number(slider.value);
        valueEl.textContent = nextVal + '%';
        if (!state.sounds) state.sounds = {};
        state.sounds[ch.id] = nextVal;
        const soundPatch = {};
        soundPatch[ch.id] = nextVal;
        sendThrottledPatch('mixer_' + ch.id, { sounds: soundPatch }, 55);
      });

      row.appendChild(header);
      row.appendChild(slider);
      container.appendChild(row);
    });
  }

  function renderWorldsGrid() {
    const grid = $('worldsGrid');
    grid.innerHTML = '';
    const t = tr();

    Shared.WORLDS.forEach(function (world) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const unlocked = state.isPro || world.free;
      const isCurrent = state.worldId === world.id;
      const isDemo = state.demoWorldId === world.id;
      btn.className = 'world-card' + (isCurrent ? ' active' : '') + (isDemo ? ' demoing' : '');

      const top = document.createElement('div');
      top.className = 'world-card-top';

      const swatch = document.createElement('span');
      swatch.className = 'world-swatch';
      swatch.style.background = world.accent;

      const badge = document.createElement('span');
      if (world.free) {
        badge.className = 'free-tag';
        badge.textContent = t.freeBadge;
      } else if (!state.isPro) {
        badge.className = 'crest-tag';
        badge.textContent = t.proBadge;
      } else {
        badge.className = 'free-tag';
        badge.textContent = '✓';
      }

      top.appendChild(swatch);
      top.appendChild(badge);

      const title = document.createElement('div');
      title.className = 'world-name';
      title.textContent = worldName(world);

      const sub = document.createElement('div');
      sub.className = 'world-sub';
      sub.textContent = worldSub(world);

      btn.appendChild(top);
      btn.appendChild(title);
      btn.appendChild(sub);

      btn.addEventListener('click', function () {
        if (!unlocked) {
          openLockedWorldSheet(world.id);
          return;
        }
        postState({ worldId: world.id });
      });

      grid.appendChild(btn);
    });
  }

  function renderTimePills() {
    const container = $('timePills');
    container.innerHTML = '';
    Shared.TIME_MODES.forEach(function (mode) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn' + (state.timeOfDay === mode.id ? ' active' : '');
      const baseLabel = state.lang === 'en' ? mode.labelEn : mode.labelRu;
      btn.textContent = mode.pro && !state.isPro ? baseLabel + ' [PRO]' : baseLabel;
      btn.addEventListener('click', function () {
        if (mode.pro && !state.isPro) {
          openProSheet();
          return;
        }
        postState({ timeOfDay: mode.id });
      });
      container.appendChild(btn);
    });
  }

  function renderSleepPills() {
    const container = $('sleepPills');
    container.innerHTML = '';
    const t = tr();
    Shared.SLEEP_OPTIONS.forEach(function (mins) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn' + (state.sleepTimerMinutes === mins ? ' active' : '');
      btn.textContent = mins === 0 ? t.sleepOff : (mins + (state.lang === 'en' ? 'm' : 'м'));
      btn.addEventListener('click', function () {
        postState({ sleepTimerMinutes: mins });
      });
      container.appendChild(btn);
    });
  }

  function renderClockPills() {
    const container = $('clockPills');
    container.innerHTML = '';
    const t = tr();
    const modes = [
      { id: 'off', label: t.clockOff },
      { id: 'minimal', label: t.clockMinimal },
      { id: 'card', label: t.clockCard }
    ];
    modes.forEach(function (m) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn' + (state.clockMode === m.id ? ' active' : '');
      btn.textContent = m.label;
      btn.addEventListener('click', function () {
        postState({ clockMode: m.id });
      });
      container.appendChild(btn);
    });
  }

  function updateCountdowns() {
    const t = tr();
    // Demo banner countdown
    const demoLeft = Billing.getActiveDemoSecondsLeft(state, Date.now());
    const banner = $('demoBanner');
    if (state.demoWorldId && demoLeft > 0) {
      const demoWorld = Shared.getWorldById(state.demoWorldId);
      const name = demoWorld ? worldName(demoWorld) : state.demoWorldId;
      $('demoBannerText').textContent = t.demoBannerPrefix + ' · ' + name + ' (' + demoLeft + 's)';
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    // Sleep timer countdown
    const sleepEl = $('sleepCountdown');
    if (state.sleepTimerMinutes > 0 && state.sleepEndsAt) {
      const msLeft = Math.max(0, state.sleepEndsAt - Date.now());
      const minsLeft = Math.floor(msLeft / 60000);
      const secsLeft = Math.floor((msLeft % 60000) / 1000);
      sleepEl.textContent = minsLeft + ':' + String(secsLeft).padStart(2, '0');
    } else {
      sleepEl.textContent = '';
    }
  }

  function renderProPlans() {
    const regionRow = $('regionPills');
    regionRow.innerHTML = '';
    const regionKeys = Object.keys(Shared.PRICING_REGIONS);
    regionKeys.forEach(function (key) {
      const meta = Shared.PRICING_REGIONS[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn' + (state.region === key ? ' active' : '');
      btn.textContent = key.toUpperCase() + ' · ' + meta.lifetimeDisplay.split(' ')[0];
      btn.addEventListener('click', function () {
        state.region = key;
        renderProPlans();
        postState({ region: key });
      });
      regionRow.appendChild(btn);
    });

    const regional = Billing.getRegionalPlans(state.region);
    const list = $('plansList');
    list.innerHTML = '';

    regional.plans.forEach(function (plan) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'plan-card' + (selectedSkuId === plan.skuId ? ' selected' : '');

      const left = document.createElement('div');
      const titleRow = document.createElement('div');
      titleRow.className = 'plan-title-row';
      titleRow.textContent = state.lang === 'en' ? plan.titleEn : plan.titleRu;

      const badgeText = state.lang === 'en' ? plan.badgeEn : plan.badgeRu;
      if (badgeText) {
        const badge = document.createElement('span');
        badge.className = 'crest-tag';
        badge.textContent = badgeText;
        titleRow.appendChild(badge);
      }

      const sub = document.createElement('div');
      sub.className = 'plan-sub';
      sub.textContent = state.lang === 'en' ? plan.subtitleEn : plan.subtitleRu;

      left.appendChild(titleRow);
      left.appendChild(sub);

      const price = document.createElement('div');
      price.className = 'plan-price';
      price.textContent = plan.displayPrice;

      card.appendChild(left);
      card.appendChild(price);

      card.addEventListener('click', function () {
        selectedSkuId = plan.skuId;
        renderProPlans();
      });

      list.appendChild(card);
    });

    const perksEl = $('proPerks');
    perksEl.innerHTML = '';
    tr().perks.forEach(function (text) {
      const item = document.createElement('div');
      item.className = 'pro-perk-item';
      item.textContent = text;
      perksEl.appendChild(item);
    });

    const activeBox = $('activeProBox');
    if (state.isPro) {
      activeBox.classList.remove('hidden');
      $('activeProText').textContent = tr().activePro + ' (' + state.planId + ')';
      $('resetFreeBtn').textContent = tr().resetFree;
    } else {
      activeBox.classList.add('hidden');
    }
  }

  function render() {
    const t = tr();
    document.documentElement.lang = state.lang === 'en' ? 'en' : 'ru';

    $('langToggle').textContent = state.lang.toUpperCase();
    const proBtn = $('headerProBtn');
    proBtn.textContent = state.isPro ? 'PRO ✓' : 'PRO';
    proBtn.classList.toggle('is-pro', Boolean(state.isPro));

    const currentWorld = Shared.getWorldById(state.worldId) || Shared.WORLDS[0];
    $('nowPlayingEyebrow').textContent = t.nowPlaying;
    $('currentWorldName').textContent = worldName(currentWorld);
    $('currentWorldSub').textContent = worldSub(currentWorld);
    $('currentWorldOrb').style.background =
      'radial-gradient(circle at 30% 30%, #fff4dc, ' + currentWorld.accent + ')';
    $('currentWorldOrb').style.boxShadow = '0 0 22px ' + currentWorld.accent + '88';

    $('brightnessLabel').textContent = t.brightness;
    $('brightnessSlider').value = String(state.brightness);
    $('brightnessValue').textContent = state.brightness + '%';

    $('mixerTitle').textContent = t.mixerTitle;
    const muteBtn = $('muteToggle');
    muteBtn.textContent = state.muted ? t.soundOff : t.soundOn;
    muteBtn.classList.toggle('active', Boolean(state.muted));

    $('masterVolumeLabel').textContent = t.masterVolume;
    $('masterVolumeSlider').value = String(state.masterVolume);
    $('masterVolumeValue').textContent = state.masterVolume + '%';

    $('mixerLockTitle').textContent = t.mixerLockTitle;
    $('mixerLockDesc').textContent = t.mixerLockDesc;
    $('mixerUnlockBtn').textContent = t.unlockPro;
    $('mixerLockBanner').classList.toggle('hidden', Boolean(state.isPro));

    $('stopDemoBtn').textContent = t.stop;
    $('demoUnlockBtn').textContent = t.unlockPro;

    $('worldsTitle').textContent = t.worldsTitle;
    $('worldsHint').textContent = t.worldsHint;
    $('timeTitle').textContent = t.timeTitle;
    $('sleepTitle').textContent = t.sleepTitle;
    $('displayTitle').textContent = t.displayTitle;
    $('clockModeLabel').textContent = t.clockMode;
    $('oledLabel').textContent = t.oledLabel;
    $('oledSub').textContent = t.oledSub;

    const oledToggle = $('oledToggle');
    oledToggle.classList.toggle('active', Boolean(state.oledOrbit));
    oledToggle.setAttribute('aria-checked', String(Boolean(state.oledOrbit)));

    $('proSheetTitle').textContent = t.proTitle;
    $('proSheetSub').textContent = t.proSub;
    $('continueToGateBtn').textContent = t.continueGate;
    $('gateEyebrow').textContent = t.gateEyebrow;
    $('gateError').textContent = t.gateError;
    $('gateBackBtn').textContent = t.gateBack;
    $('gateRefreshBtn').textContent = t.gateRefresh;

    renderMixerChannels();
    renderWorldsGrid();
    renderTimePills();
    renderSleepPills();
    renderClockPills();
    updateCountdowns();

    if (!$('proSheet').classList.contains('hidden')) {
      renderProPlans();
    }

    const connState = $('connStatus').dataset.state || 'reconnecting';
    setConnectionState(connState);
  }

  function openLockedWorldSheet(worldId) {
    const world = Shared.getWorldById(worldId);
    if (!world) return;
    pendingLockedWorldId = world.id;
    $('lockedWorldTitle').textContent = worldName(world);
    $('lockedWorldSub').textContent = worldSub(world);
    $('lockedDemoBtn').textContent = tr().demoBtn;
    $('lockedUnlockBtn').textContent = tr().unlockPro;
    $('worldActionSheet').classList.remove('hidden');
  }

  function closeLockedWorldSheet() {
    $('worldActionSheet').classList.add('hidden');
    pendingLockedWorldId = null;
  }

  function openProSheet() {
    $('proPlanStep').classList.remove('hidden');
    $('proGateStep').classList.add('hidden');
    $('gateError').classList.add('hidden');
    renderProPlans();
    $('proSheet').classList.remove('hidden');
  }

  function closeProSheet() {
    $('proSheet').classList.add('hidden');
    activeChallenge = null;
  }

  async function loadChallenge() {
    $('gateError').classList.add('hidden');
    $('gateQuestion').textContent = '…';
    const optsEl = $('gateOptions');
    optsEl.innerHTML = '';

    try {
      const res = await fetch('/api/billing/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (!res.ok || !data || !data.challengeId) {
        throw new Error('CHALLENGE_ERROR');
      }
      activeChallenge = data;
      $('gateQuestion').textContent = data.question;
      data.options.forEach(function (opt) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gate-option-btn';
        btn.textContent = String(opt);
        btn.addEventListener('click', function () {
          submitUnlock(opt);
        });
        optsEl.appendChild(btn);
      });
    } catch (_err) {
      showToast(tr().syncErrorToast);
    }
  }

  async function submitUnlock(answer) {
    if (!activeChallenge) return;
    try {
      const res = await fetch('/api/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skuId: selectedSkuId,
          challengeId: activeChallenge.challengeId,
          answer: answer
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        $('gateError').classList.remove('hidden');
        setTimeout(loadChallenge, 750);
        return;
      }
      if (data.state) {
        state = data.state;
      }
      closeProSheet();
      render();
      showToast(tr().proUnlockedToast);
    } catch (_err) {
      showToast(tr().syncErrorToast);
    }
  }

  async function resetToFree() {
    try {
      const res = await fetch('/api/billing/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (res.ok && data.state) {
        state = data.state;
        closeProSheet();
        render();
        showToast(tr().resetToast);
      }
    } catch (_err) {
      showToast(tr().syncErrorToast);
    }
  }

  function bindEvents() {
    $('langToggle').addEventListener('click', function () {
      const nextLang = state.lang === 'ru' ? 'en' : 'ru';
      state.lang = nextLang;
      render();
      postState({ lang: nextLang });
    });

    $('headerProBtn').addEventListener('click', openProSheet);
    $('mixerUnlockBtn').addEventListener('click', openProSheet);
    $('demoUnlockBtn').addEventListener('click', openProSheet);

    $('stopDemoBtn').addEventListener('click', function () {
      postState({ stopDemo: true });
    });

    $('brightnessSlider').addEventListener('input', function () {
      const val = Number($('brightnessSlider').value);
      state.brightness = val;
      $('brightnessValue').textContent = val + '%';
      sendThrottledPatch('brightness', { brightness: val }, 55);
    });

    $('masterVolumeSlider').addEventListener('input', function () {
      const val = Number($('masterVolumeSlider').value);
      state.masterVolume = val;
      $('masterVolumeValue').textContent = val + '%';
      sendThrottledPatch('masterVolume', { masterVolume: val }, 55);
    });

    $('muteToggle').addEventListener('click', function () {
      postState({ muted: !state.muted });
    });

    $('oledToggle').addEventListener('click', function () {
      postState({ oledOrbit: !state.oledOrbit });
    });

    // Locked world sheet
    $('closeWorldActionBtn').addEventListener('click', closeLockedWorldSheet);
    $('worldActionSheet').addEventListener('click', function (e) {
      if (e.target === $('worldActionSheet')) closeLockedWorldSheet();
    });
    $('lockedDemoBtn').addEventListener('click', function () {
      const targetId = pendingLockedWorldId;
      closeLockedWorldSheet();
      if (targetId) {
        postState({ startDemoWorldId: targetId }).then(function (res) {
          if (res && res.ok) showToast(tr().demoStartedToast);
        });
      }
    });
    $('lockedUnlockBtn').addEventListener('click', function () {
      closeLockedWorldSheet();
      openProSheet();
    });

    // Pro sheet
    $('closeProSheetBtn').addEventListener('click', closeProSheet);
    $('proSheet').addEventListener('click', function (e) {
      if (e.target === $('proSheet')) closeProSheet();
    });
    $('continueToGateBtn').addEventListener('click', function () {
      $('proPlanStep').classList.add('hidden');
      $('proGateStep').classList.remove('hidden');
      loadChallenge();
    });
    $('gateBackBtn').addEventListener('click', function () {
      $('proGateStep').classList.add('hidden');
      $('proPlanStep').classList.remove('hidden');
    });
    $('gateRefreshBtn').addEventListener('click', loadChallenge);
    $('resetFreeBtn').addEventListener('click', resetToFree);
  }

  function connectSse() {
    if (eventSource) {
      try { eventSource.close(); } catch (_err) {}
    }
    setConnectionState('reconnecting');
    try {
      eventSource = new EventSource('/api/events');
      eventSource.onopen = function () {
        setConnectionState('connected');
      };
      eventSource.addEventListener('state', function (event) {
        setConnectionState('connected');
        try {
          const nextState = JSON.parse(event.data);
          if (nextState && typeof nextState === 'object') {
            state = nextState;
            render();
          }
        } catch (_parseErr) {
          // Ignore malformed event
        }
      });
      eventSource.onerror = function () {
        if (eventSource && eventSource.readyState === EventSource.CLOSED) {
          setConnectionState('offline');
        } else {
          setConnectionState('reconnecting');
        }
      };
    } catch (_err) {
      setConnectionState('offline');
    }
  }

  async function init() {
    bindEvents();
    render();

    try {
      const res = await fetch('/api/state');
      const data = await res.json();
      if (res.ok && data && data.state) {
        state = data.state;
        render();
      }
    } catch (_err) {
      setConnectionState('offline');
    }

    connectSse();

    demoInterval = setInterval(updateCountdowns, 1000);
    sleepInterval = setInterval(updateCountdowns, 1000);
    window.addEventListener('beforeunload', function () {
      if (eventSource) eventSource.close();
      if (demoInterval) clearInterval(demoInterval);
      if (sleepInterval) clearInterval(sleepInterval);
    });
  }

  init();
})();
