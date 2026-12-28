/**
 * Cozy Voxel Worlds TV — 10-Foot TV Controller & D-Pad Navigation Engine
 * Vanilla JS, zero external dependencies, zero ads, zero third-party trademarks.
 */
(function () {
  'use strict';

  var Shared = window.CozyShared;
  var Billing = window.CozyBilling;
  var I18n = window.CozyI18n;
  var VoxelEngine = window.CozyVoxelEngine;
  var AudioEngineMod = window.CozyAudioEngine;

  if (!Shared || !Billing || !I18n || !VoxelEngine || !AudioEngineMod) {
    return;
  }

  var STORAGE_KEY = Shared.APP_META && Shared.APP_META.storageKey
    ? Shared.APP_META.storageKey
    : 'cozy_voxel_state_v1';

  var IS_HTTP = typeof window.location === 'object' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  // ---------------------------------------------------------------------------
  // Runtime State
  // ---------------------------------------------------------------------------
  var state = loadLocalState();
  var serverOnline = false;
  var serverInfo = null;
  var eventSource = null;

  var viewMode = window.location.hash === '#screensaver' ? 'screensaver' : 'menu';
  var activeDrawerTab = 'collection';
  var activeModal = null; // null | 'pro' | 'parental' | 'qr'
  var currentFocusEl = null;
  var lastMainFocusEl = null;
  var backExitArmedAt = 0;

  var pendingDemoWorldId = null;
  var pendingPurchaseSkuId = null;
  var currentParentalChallenge = null;
  var demoBannerInterval = null;
  var sequencerLastSwitchAt = Date.now();
  var sleepCompleted = false;
  var toastTimer = null;
  var orbitSyncRaf = 0;

  var voxelRenderer = null;
  var audioEngine = null;

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  var dom = {};

  function cacheDom() {
    dom.body = document.body;
    dom.voxelCanvas = document.getElementById('voxel-canvas');
    dom.nightlight = document.getElementById('nightlight-overlay');
    dom.sleepCurtain = document.getElementById('sleep-curtain');
    dom.sleepCurtainLabel = document.getElementById('sleep-curtain-label');

    dom.clock = document.getElementById('cozy-clock');
    dom.clockTime = document.getElementById('clock-time');
    dom.clockPeriod = document.getElementById('clock-period');
    dom.clockDate = document.getElementById('clock-date');
    dom.clockWorld = document.getElementById('clock-world');

    dom.demoBanner = document.getElementById('demo-banner');
    dom.demoBannerText = document.getElementById('demo-banner-text');
    dom.demoUnlockBtn = document.getElementById('demo-unlock-btn');
    dom.demoCloseBtn = document.getElementById('demo-close-btn');

    dom.mainMenu = document.getElementById('main-menu');
    dom.hiddenHint = document.getElementById('hidden-hint');
    dom.planBadge = document.getElementById('plan-badge');
    dom.pillTime = document.getElementById('pill-time');
    dom.pillSleep = document.getElementById('pill-sleep');
    dom.pillAudio = document.getElementById('pill-audio');

    dom.btnQr = document.getElementById('btn-qr');
    dom.btnMenu = document.getElementById('btn-menu');
    dom.btnFullscreen = document.getElementById('btn-fullscreen');
    dom.btnAllWorlds = document.getElementById('btn-all-worlds');

    dom.heroGrid = document.getElementById('hero-grid');
    dom.quickScenes = document.getElementById('quick-scenes');

    dom.drawer = document.getElementById('drawer-panel');
    dom.drawerBackdrop = document.getElementById('drawer-backdrop');
    dom.drawerCloseBtn = document.getElementById('drawer-close-btn');
    dom.drawerTabs = Array.prototype.slice.call(document.querySelectorAll('.drawer-tab'));
    dom.sequencerOptions = document.getElementById('sequencer-options');
    dom.sequencerPoolOptions = document.getElementById('sequencer-pool-options');
    dom.collectionGrid = document.getElementById('collection-grid');
    dom.focusHudPill = document.getElementById('focus-hud-pill');

    dom.masterVolumeVal = document.getElementById('master-volume-val');
    dom.masterVolumeFill = document.getElementById('master-volume-fill');
    dom.mixerMasterSlider = document.getElementById('mixer-master-slider');
    dom.mixerMuteBtn = document.getElementById('mixer-mute-btn');
    dom.mixerLockBanner = document.getElementById('mixer-lock-banner');
    dom.mixerDemoBtn = document.getElementById('mixer-demo-btn');
    dom.mixerUnlockBtn = document.getElementById('mixer-unlock-btn');
    dom.mixerChannels = document.getElementById('mixer-channels');

    dom.settingSleepOptions = document.getElementById('setting-sleep-options');
    dom.settingTimeOptions = document.getElementById('setting-time-options');
    dom.settingSeasonOptions = document.getElementById('setting-season-options');
    dom.settingWeatherOptions = document.getElementById('setting-weather-options');
    dom.brightnessVal = document.getElementById('brightness-val');
    dom.brightnessFill = document.getElementById('brightness-fill');
    dom.brightnessSlider = document.getElementById('brightness-slider');
    dom.settingProDesc = document.getElementById('setting-pro-desc');
    dom.settingsProBtn = document.getElementById('settings-pro-btn');

    dom.proModal = document.getElementById('pro-modal');
    dom.proCloseBtn = document.getElementById('pro-close-btn');
    dom.proPlansGrid = document.getElementById('pro-plans-grid');
    dom.proDemoBtn = document.getElementById('pro-demo-btn');
    dom.proRestoreBtn = document.getElementById('pro-restore-btn');

    dom.parentalModal = document.getElementById('parental-gate-modal');
    dom.parentalQuestion = document.getElementById('parental-question');
    dom.parentalOptions = document.getElementById('parental-options');
    dom.parentalError = document.getElementById('parental-error');
    dom.parentalCancelBtn = document.getElementById('parental-cancel-btn');

    dom.qrModal = document.getElementById('qr-modal');
    dom.qrCloseBtn = document.getElementById('qr-close-btn');
    dom.qrSvgContainer = document.getElementById('qr-svg-container');
    dom.qrUrlText = document.getElementById('qr-url-text');
    dom.qrOfflineNote = document.getElementById('qr-offline-note');

    dom.toast = document.getElementById('toast');
  }

  // ---------------------------------------------------------------------------
  // Translation Helper & Storage
  // ---------------------------------------------------------------------------
  function t(key, vars) {
    return I18n.t(key, state.lang, vars);
  }

  function worldName(world) {
    if (!world) return '';
    return state.lang === 'en' ? world.nameEn : world.nameRu;
  }

  function worldSubtitle(world) {
    if (!world) return '';
    return state.lang === 'en' ? world.subtitleEn : world.subtitleRu;
  }

  function loadLocalState() {
    var base = Shared.createDefaultState();
    base.region = Billing.detectDefaultRegion();
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(base).forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(parsed, k)) {
              base[k] = parsed[k];
            }
          });
        }
      }
    } catch (_err) {
      // Ignore storage errors in restricted WebViews
    }
    return base;
  }

  function saveLocalState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota or sandboxed storage errors
    }
  }

  function showToast(message, durationMs) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.remove('is-hidden');
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      dom.toast.classList.add('is-hidden');
    }, durationMs || 2800);
  }

  function getActiveWorldId() {
    if (state.demoWorldId && state.demoEndsAt && Date.now() < state.demoEndsAt) {
      return state.demoWorldId;
    }
    return state.worldId;
  }

  function getEffectiveTimeOfDay() {
    return Shared.resolveEffectiveTimeOfDay(state.timeOfDay, new Date());
  }

  // ---------------------------------------------------------------------------
  // State Patching & Server Sync
  // ---------------------------------------------------------------------------
  function applyLocalAndSync(patch, options) {
    var opts = options || {};
    var res = Shared.applyStatePatch(state, patch, { now: Date.now() });
    if (!res.ok) {
      if (res.error === 'PRO_REQUIRED') {
        if (res.targetWorldId) {
          pendingDemoWorldId = res.targetWorldId;
        }
        openProModal();
      }
      return res;
    }

    var prevWorld = getActiveWorldId();
    state = res.state;
    saveLocalState();
    try {
      if (window.AndroidNative && typeof window.AndroidNative.syncTvState === 'function') {
        window.AndroidNative.syncTvState(JSON.stringify(state));
      }
    } catch (_err) {
      // Ignore native bridge sync errors
    }

    if (prevWorld !== getActiveWorldId()) {
      sequencerLastSwitchAt = Date.now();
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'sleepTimerMinutes')) {
      sleepCompleted = false;
      updateSleepCurtain(false);
    }

    syncEngines();
    renderAll();

    if (IS_HTTP && serverOnline && !opts.skipRemote) {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      }).then(function (resp) {
        if (!resp.ok) return null;
        return resp.json();
      }).then(function (body) {
        if (body && body.state) {
          mergeExternalState(body.state);
        }
      }).catch(function () {
        // Stay gracefully in local mode
      });
    }

    return res;
  }

  function mergeExternalState(incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    var prevLang = state.lang;
    var prevTod = getEffectiveTimeOfDay();
    var prevWorld = getActiveWorldId();

    state = Object.assign({}, Shared.createDefaultState(), state, incoming);
    saveLocalState();

    if (incoming.sleepTimerMinutes === 0 || (incoming.sleepEndsAt && incoming.sleepEndsAt > Date.now())) {
      sleepCompleted = false;
      updateSleepCurtain(false);
    }

    syncEngines();
    renderAll(prevLang !== state.lang || prevTod !== getEffectiveTimeOfDay());

    if (prevWorld !== getActiveWorldId()) {
      sequencerLastSwitchAt = Date.now();
    }
  }

  function connectServerIfAvailable() {
    if (!IS_HTTP || typeof fetch !== 'function') return;

    fetch('/api/info')
      .then(function (r) {
        if (!r.ok) throw new Error('NO_SERVER');
        return r.json();
      })
      .then(function (info) {
        serverOnline = true;
        serverInfo = info;
        if (activeModal === 'qr') renderQrModal();
        return fetch('/api/state');
      })
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .then(function (body) {
        if (body && body.state) {
          mergeExternalState(body.state);
        } else if (body && body.worldId) {
          mergeExternalState(body);
        }
        startSse();
      })
      .catch(function () {
        serverOnline = false;
      });
  }

  function startSse() {
    if (!IS_HTTP || typeof window.EventSource !== 'function' || eventSource) return;
    function handleSseEvent(ev) {
      if (!ev || !ev.data) return;
      try {
        var payload = JSON.parse(ev.data);
        var next = payload && payload.state ? payload.state : payload;
        if (next && typeof next === 'object' && next.worldId) {
          mergeExternalState(next);
        }
      } catch (_err) {
        // Ignore malformed event
      }
    }
    try {
      eventSource = new window.EventSource('/api/events');
      eventSource.addEventListener('state', handleSseEvent);
      eventSource.onmessage = handleSseEvent;
      eventSource.onerror = function () {
        // Browser auto-reconnects; keep offline state intact without console noise
      };
    } catch (_err) {
      eventSource = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Engine Synchronization (Voxel + WebAudio)
  // ---------------------------------------------------------------------------
  function syncEngines() {
    var activeWorld = getActiveWorldId();
    var tod = getEffectiveTimeOfDay();

    if (voxelRenderer) {
      voxelRenderer.setState({
        worldId: activeWorld,
        timeOfDay: tod,
        brightness: state.brightness,
        oledOrbit: state.oledOrbit
      });
    }

    if (dom.nightlight) {
      var dim = Math.max(0, (100 - state.brightness) / 100);
      dom.nightlight.style.backgroundColor = 'rgba(18, 12, 6, ' + (dim * 0.42).toFixed(3) + ')';
    }
    if (dom.qrSvgContainer) {
      dom.qrSvgContainer.classList.toggle('is-night-dimmed', Number(state.brightness) < 65);
    }

    if (audioEngine) {
      audioEngine.setMasterVolume(state.masterVolume);
      audioEngine.setMuted(state.muted);
      var sounds = state.isPro || state.demoWorldId
        ? state.sounds
        : Shared.getDefaultSoundsForWorld(activeWorld);
      audioEngine.setMix(sounds);
    }
  }

  function unlockAudioOnGesture() {
    if (audioEngine && !audioEngine.isUnlocked()) {
      audioEngine.unlock();
      syncEngines();
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function applyStaticI18n() {
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i += 1) {
      var el = nodes[i];
      var key = el.getAttribute('data-i18n');
      if (key) {
        el.textContent = t(key);
      }
    }
    document.documentElement.lang = state.lang === 'en' ? 'en' : 'ru';
  }

  function renderTopBar() {
    var isDemo = Boolean(state.demoWorldId && state.demoEndsAt && Date.now() < state.demoEndsAt);
    if (dom.planBadge) {
      if (state.isPro) {
        dom.planBadge.textContent = t('badgePro');
        dom.planBadge.className = 'plan-badge badge-pro';
      } else if (isDemo) {
        var left = Billing.getActiveDemoSecondsLeft(state);
        dom.planBadge.textContent = t('statusDemoShort', { sec: left });
        dom.planBadge.className = 'plan-badge badge-pro';
      } else {
        dom.planBadge.textContent = t('badgeFree');
        dom.planBadge.className = 'plan-badge badge-free';
      }
    }

    if (dom.pillTime) {
      dom.pillTime.textContent = t('time_' + state.timeOfDay);
    }

    if (dom.pillSleep) {
      if (state.sleepEndsAt && state.sleepEndsAt > Date.now()) {
        var remMin = Math.max(1, Math.ceil((state.sleepEndsAt - Date.now()) / 60000));
        dom.pillSleep.textContent = t('statusSleepShort', { min: remMin });
        dom.pillSleep.classList.remove('is-hidden');
      } else {
        dom.pillSleep.classList.add('is-hidden');
      }
    }

    if (dom.pillAudio) {
      dom.pillAudio.textContent = state.muted
        ? t('statusMuted')
        : t('statusSoundOn') + ' ' + state.masterVolume + '%';
    }
  }

  function createWorldCard(world, zoneName, compact) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'world-card focusable';
    btn.setAttribute('data-zone', zoneName);
    btn.setAttribute('data-world-id', world.id);

    var isActive = getActiveWorldId() === world.id;
    var isProWorld = !world.free;
    if (isProWorld) btn.classList.add('is-pro');
    if (isActive) btn.classList.add('is-active');

    var thumbWrap = document.createElement('div');
    thumbWrap.className = 'world-thumb-wrap';

    var canvas = document.createElement('canvas');
    canvas.className = 'world-thumb';
    canvas.width = compact ? 288 : 352;
    canvas.height = compact ? 162 : 198;
    thumbWrap.appendChild(canvas);

    var badges = document.createElement('div');
    badges.className = 'world-card-badges';

    var tierBadge = document.createElement('span');
    tierBadge.className = 'card-badge ' + (isProWorld ? 'card-badge-pro' : 'card-badge-free');
    tierBadge.textContent = isProWorld ? t('worldProTag') : t('worldFreeTag');
    badges.appendChild(tierBadge);

    if (isActive) {
      var actBadge = document.createElement('span');
      actBadge.className = 'card-badge card-badge-active';
      actBadge.textContent = t('worldActiveTag');
      badges.appendChild(actBadge);
    }

    var favList = Array.isArray(state.favorites) ? state.favorites : [];
    var isFav = favList.indexOf(world.id) !== -1;
    var favBtn = document.createElement('span');
    favBtn.className = 'world-fav-btn' + (isFav ? ' is-fav' : '');
    favBtn.setAttribute('role', 'button');
    favBtn.setAttribute('tabindex', '0');
    favBtn.setAttribute('aria-label', isFav ? t('favRemove') : t('favAdd'));
    favBtn.setAttribute('title', isFav ? t('favRemove') : t('favAdd'));
    favBtn.textContent = isFav ? '★' : '☆';
    favBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      unlockAudioOnGesture();
      toggleFavoriteWorld(world.id);
    });
    favBtn.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        toggleFavoriteWorld(world.id);
      }
    });
    thumbWrap.appendChild(favBtn);

    thumbWrap.appendChild(badges);
    btn.appendChild(thumbWrap);

    var body = document.createElement('div');
    body.className = 'world-card-body';

    var title = document.createElement('div');
    title.className = 'world-card-title';
    title.textContent = worldName(world);
    body.appendChild(title);

    var sub = document.createElement('div');
    sub.className = 'world-card-sub';
    sub.textContent = worldSubtitle(world);
    body.appendChild(sub);

    btn.appendChild(body);

    btn.addEventListener('click', function () {
      unlockAudioOnGesture();
      handleSelectWorld(world);
    });

    // Defer thumbnail draw slightly for instant DOM paint
    var tod = getEffectiveTimeOfDay();
    try {
      VoxelEngine.renderThumbnail(canvas, world.id, tod);
    } catch (_err) {
      // Safe fallback on limited canvas environments
    }

    return btn;
  }

  function renderHeroAndQuick() {
    var activeFocusWorldId = currentFocusEl ? currentFocusEl.getAttribute('data-world-id') : null;
    var activeFocusZone = currentFocusEl ? currentFocusEl.getAttribute('data-zone') : null;

    dom.heroGrid.innerHTML = '';
    for (var i = 0; i < Shared.FEATURED_WORLD_IDS.length; i += 1) {
      var w = Shared.getWorldById(Shared.FEATURED_WORLD_IDS[i]);
      if (w) {
        dom.heroGrid.appendChild(createWorldCard(w, 'hero', false));
      }
    }

    dom.quickScenes.innerHTML = '';
    for (var q = 0; q < Shared.QUICK_SCENE_IDS.length; q += 1) {
      (function (world) {
        if (!world) return;
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'quick-chip focusable';
        chip.setAttribute('data-zone', 'quick');
        chip.setAttribute('data-world-id', world.id);
        if (!world.free) chip.classList.add('is-pro');
        if (getActiveWorldId() === world.id) chip.classList.add('is-active');

        var dot = document.createElement('span');
        dot.className = 'quick-chip-dot';
        dot.style.backgroundColor = world.accent || '#E0A958';
        chip.appendChild(dot);

        var label = document.createElement('span');
        label.textContent = worldName(world);
        chip.appendChild(label);

        if (!world.free && !state.isPro) {
          var pro = document.createElement('span');
          pro.className = 'quick-chip-pro';
          pro.textContent = 'PRO';
          chip.appendChild(pro);
        }

        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          handleSelectWorld(world);
        });
        dom.quickScenes.appendChild(chip);
      })(Shared.getWorldById(Shared.QUICK_SCENE_IDS[q]));
    }

    if (activeFocusWorldId && (activeFocusZone === 'hero' || activeFocusZone === 'quick')) {
      var selector = '[data-zone="' + activeFocusZone + '"][data-world-id="' + activeFocusWorldId + '"]';
      var restore = document.querySelector(selector);
      if (restore) setFocus(restore);
    }
  }

  function updateWorldCardActiveStates() {
    var activeId = getActiveWorldId();
    var cards = document.querySelectorAll('.world-card');
    for (var i = 0; i < cards.length; i += 1) {
      var card = cards[i];
      var wid = card.getAttribute('data-world-id');
      var isAct = wid === activeId;
      card.classList.toggle('is-active', isAct);
      var badges = card.querySelector('.world-card-badges');
      if (badges) {
        var existing = badges.querySelector('.card-badge-active');
        if (isAct && !existing) {
          var actBadge = document.createElement('span');
          actBadge.className = 'card-badge card-badge-active';
          actBadge.textContent = t('worldActiveTag');
          badges.appendChild(actBadge);
        } else if (!isAct && existing) {
          existing.remove();
        }
      }
    }

    var chips = document.querySelectorAll('.quick-chip');
    for (var j = 0; j < chips.length; j += 1) {
      chips[j].classList.toggle('is-active', chips[j].getAttribute('data-world-id') === activeId);
    }
  }

  function toggleFavoriteWorld(worldId) {
    var list = Array.isArray(state.favorites) ? state.favorites.slice() : [];
    var idx = list.indexOf(worldId);
    if (idx === -1) {
      list.push(worldId);
    } else {
      list.splice(idx, 1);
    }
    applyLocalAndSync({ favorites: list });
    renderHeroAndQuick();
    renderCollectionDrawer();
  }

  function renderCollectionDrawer() {
    dom.sequencerOptions.innerHTML = '';
    for (var s = 0; s < Shared.SEQUENCER_OPTIONS.length; s += 1) {
      (function (min) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable';
        chip.setAttribute('data-seq-min', String(min));
        if (state.sequencerMinutes === min) chip.classList.add('is-active');
        if (min > 0 && !state.isPro) chip.classList.add('is-pro-locked');
        chip.textContent = min === 0 ? t('sequencerOff') : t('sequencerMin', { n: min });
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          if (min > 0 && !state.isPro) {
            openProModal();
            return;
          }
          var res = applyLocalAndSync({ sequencerMinutes: min });
          if (res && res.ok) {
            sequencerLastSwitchAt = Date.now();
            showToast(min === 0 ? t('toastSeqOff') : t('toastSeqSet', { min: min }));
          }
        });
        dom.sequencerOptions.appendChild(chip);
      })(Shared.SEQUENCER_OPTIONS[s]);
    }

    if (dom.sequencerPoolOptions) {
      dom.sequencerPoolOptions.innerHTML = '';
      var curPool = state.sequencerPool || 'all';
      ['all', 'favorites'].forEach(function (poolId) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable' + (curPool === poolId ? ' is-active' : '');
        chip.textContent = poolId === 'favorites' ? t('seqPoolFavorites') : t('seqPoolAll');
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          applyLocalAndSync({ sequencerPool: poolId });
          renderCollectionDrawer();
        });
        dom.sequencerPoolOptions.appendChild(chip);
      });
    }

    dom.collectionGrid.innerHTML = '';
    for (var i = 0; i < Shared.WORLDS.length; i += 1) {
      dom.collectionGrid.appendChild(createWorldCard(Shared.WORLDS[i], 'drawer-collection', true));
    }
  }

  function renderMixer() {
    dom.masterVolumeVal.textContent = state.muted ? t('statusMuted') : state.masterVolume + '%';
    dom.masterVolumeFill.style.width = (state.muted ? 0 : state.masterVolume) + '%';
    dom.mixerMuteBtn.textContent = state.muted ? t('mixerUnmute') : t('mixerMute');

    var isUnlocked = state.isPro || Boolean(state.demoWorldId && state.demoEndsAt && Date.now() < state.demoEndsAt);
    dom.mixerLockBanner.classList.toggle('is-hidden', state.isPro);
    dom.mixerChannels.classList.toggle('is-locked', !isUnlocked);

    dom.mixerChannels.innerHTML = '';
    var activeSounds = isUnlocked ? state.sounds : Shared.getDefaultSoundsForWorld(getActiveWorldId());

    for (var i = 0; i < Shared.SOUND_CHANNELS.length; i += 1) {
      (function (ch) {
        var val = activeSounds && typeof activeSounds[ch.id] === 'number' ? activeSounds[ch.id] : 0;

        var card = document.createElement('div');
        card.className = 'mixer-channel-card';

        var head = document.createElement('div');
        head.className = 'mixer-row-head';

        var labelWrap = document.createElement('div');
        labelWrap.className = 'channel-label-wrap';

        var dot = document.createElement('span');
        dot.className = 'channel-dot';
        dot.style.backgroundColor = ch.color;
        labelWrap.appendChild(dot);

        var nameSpan = document.createElement('span');
        nameSpan.className = 'setting-label';
        nameSpan.textContent = t('sound_' + ch.id);
        labelWrap.appendChild(nameSpan);

        var valSpan = document.createElement('span');
        valSpan.className = 'slider-val';
        valSpan.textContent = val + '%';

        head.appendChild(labelWrap);
        head.appendChild(valSpan);
        card.appendChild(head);

        var sliderBtn = document.createElement('button');
        sliderBtn.type = 'button';
        sliderBtn.className = 'tv-slider focusable';
        sliderBtn.setAttribute('data-mixer-channel', ch.id);
        sliderBtn.setAttribute('aria-label', t('sound_' + ch.id));

        var track = document.createElement('span');
        track.className = 'tv-slider-track';

        var fill = document.createElement('span');
        fill.className = 'tv-slider-fill';
        fill.style.width = val + '%';
        fill.style.background = ch.color;

        track.appendChild(fill);
        sliderBtn.appendChild(track);

        sliderBtn.addEventListener('click', function (ev) {
          unlockAudioOnGesture();
          if (!state.isPro) {
            openProModal();
            return;
          }
          var rect = sliderBtn.getBoundingClientRect();
          if (rect.width > 0 && ev.clientX > 0) {
            var pct = Math.round(((ev.clientX - rect.left) / rect.width) * 100);
            pct = Math.max(0, Math.min(100, pct));
            var patch = { sounds: {} };
            patch.sounds[ch.id] = pct;
            applyLocalAndSync(patch);
          } else {
            adjustChannelVolume(ch.id, 10);
          }
        });

        card.appendChild(sliderBtn);
        dom.mixerChannels.appendChild(card);
      })(Shared.SOUND_CHANNELS[i]);
    }
  }

  function renderSettings() {
    // Sleep timer options
    dom.settingSleepOptions.innerHTML = '';
    for (var i = 0; i < Shared.SLEEP_OPTIONS.length; i += 1) {
      (function (min) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable';
        chip.textContent = min === 0 ? t('settingSleepOff') : t('settingSleepMin', { n: min });
        if (state.sleepTimerMinutes === min) chip.classList.add('is-active');
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          var res = applyLocalAndSync({ sleepTimerMinutes: min });
          if (res && res.ok) {
            showToast(min === 0 ? t('toastSleepOff') : t('toastSleepSet', { min: min }));
          }
        });
        dom.settingSleepOptions.appendChild(chip);
      })(Shared.SLEEP_OPTIONS[i]);
    }

    // Time of day options
    dom.settingTimeOptions.innerHTML = '';
    for (var j = 0; j < Shared.TIME_MODES.length; j += 1) {
      (function (tm) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable';
        chip.textContent = t('time_' + tm.id);
        if (state.timeOfDay === tm.id) chip.classList.add('is-active');
        if (tm.pro && !state.isPro) chip.classList.add('is-pro-locked');
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          if (tm.pro && !state.isPro) {
            openProModal();
            return;
          }
          applyLocalAndSync({ timeOfDay: tm.id });
          renderHeroAndQuick();
          renderCollectionDrawer();
        });
        dom.settingTimeOptions.appendChild(chip);
      })(Shared.TIME_MODES[j]);
    }

    // Evening Ritual toggle
    var eveningChips = document.querySelectorAll('[data-evening-ritual]');
    for (var e = 0; e < eveningChips.length; e += 1) {
      var isEv = eveningChips[e].getAttribute('data-evening-ritual') === 'true';
      eveningChips[e].classList.toggle('is-active', Boolean(state.eveningRitual) === isEv);
    }

    // Season chips
    if (dom.settingSeasonOptions && Array.isArray(Shared.SEASONS)) {
      dom.settingSeasonOptions.innerHTML = '';
      var curSeason = state.season || 'auto';
      Shared.SEASONS.forEach(function (seasonId) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable' + (curSeason === seasonId ? ' is-active' : '');
        chip.textContent = t('season_' + seasonId);
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          applyLocalAndSync({ season: seasonId });
          renderSettingsDrawer();
        });
        dom.settingSeasonOptions.appendChild(chip);
      });
    }

    // Weather override chips (Pro-gated when !== 'auto')
    if (dom.settingWeatherOptions && Array.isArray(Shared.WEATHER_MODES)) {
      dom.settingWeatherOptions.innerHTML = '';
      var curWeather = state.weatherOverride || 'auto';
      Shared.WEATHER_MODES.forEach(function (wId) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip focusable' + (curWeather === wId ? ' is-active' : '');
        if (wId !== 'auto' && !state.isPro) chip.classList.add('is-pro-locked');
        chip.textContent = t('weather_' + wId);
        chip.addEventListener('click', function () {
          unlockAudioOnGesture();
          if (wId !== 'auto' && !state.isPro) {
            openProModal();
            return;
          }
          applyLocalAndSync({ weatherOverride: wId });
          renderSettingsDrawer();
        });
        dom.settingWeatherOptions.appendChild(chip);
      });
    }

    // Clock mode & 24h toggle
    var clockChips = document.querySelectorAll('[data-clock-mode]');
    for (var c = 0; c < clockChips.length; c += 1) {
      clockChips[c].classList.toggle('is-active', clockChips[c].getAttribute('data-clock-mode') === state.clockMode);
    }
    var fmtChips = document.querySelectorAll('[data-clock-24h]');
    for (var f = 0; f < fmtChips.length; f += 1) {
      var is24 = fmtChips[f].getAttribute('data-clock-24h') === 'true';
      fmtChips[f].classList.toggle('is-active', state.clock24h === is24);
    }

    // Brightness
    dom.brightnessVal.textContent = state.brightness + '%';
    dom.brightnessFill.style.width = state.brightness + '%';

    // OLED Orbit
    var oledChips = document.querySelectorAll('[data-oled-orbit]');
    for (var o = 0; o < oledChips.length; o += 1) {
      var isOn = oledChips[o].getAttribute('data-oled-orbit') === 'true';
      oledChips[o].classList.toggle('is-active', state.oledOrbit === isOn);
    }

    // Language
    var langChips = document.querySelectorAll('[data-lang]');
    for (var l = 0; l < langChips.length; l += 1) {
      langChips[l].classList.toggle('is-active', langChips[l].getAttribute('data-lang') === state.lang);
    }

    // Region
    var regChips = document.querySelectorAll('[data-region]');
    for (var r = 0; r < regChips.length; r += 1) {
      regChips[r].classList.toggle('is-active', regChips[r].getAttribute('data-region') === state.region);
    }

    // Pro card
    dom.settingProDesc.textContent = state.isPro
      ? t('settingProCardActive', { plan: state.planId || 'PRO' })
      : t('settingProCardFree');
  }

  function renderProPlans() {
    var bundle = Billing.getRegionalPlans(state.region);
    dom.proPlansGrid.innerHTML = '';

    for (var i = 0; i < bundle.plans.length; i += 1) {
      (function (plan) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'plan-card focusable' + (plan.highlighted ? ' is-highlighted' : '');
        btn.setAttribute('data-sku-id', plan.skuId);

        var badgeText = state.lang === 'en' ? plan.badgeEn : plan.badgeRu;
        if (badgeText) {
          var badge = document.createElement('span');
          badge.className = 'plan-badge-top';
          badge.textContent = badgeText;
          btn.appendChild(badge);
        }

        var title = document.createElement('span');
        title.className = 'plan-title';
        title.textContent = state.lang === 'en' ? plan.titleEn : plan.titleRu;
        btn.appendChild(title);

        var price = document.createElement('span');
        price.className = 'plan-price';
        var suffix = plan.period === 'month'
          ? t('proPerMonth')
          : plan.period === 'year'
            ? t('proPerYear')
            : '';
        price.textContent = plan.displayPrice + (suffix ? ' ' + suffix : '');
        btn.appendChild(price);

        var sub = document.createElement('span');
        sub.className = 'plan-sub';
        sub.textContent = state.lang === 'en' ? plan.subtitleEn : plan.subtitleRu;
        btn.appendChild(sub);

        btn.addEventListener('click', function () {
          unlockAudioOnGesture();
          pendingPurchaseSkuId = plan.skuId;
          openParentalGate();
        });

        dom.proPlansGrid.appendChild(btn);
      })(bundle.plans[i]);
    }
  }

  function isStaticRemoteHost() {
    return typeof location !== 'undefined' &&
      (location.protocol === 'file:' || (location.hostname && location.hostname.endsWith('.github.io')));
  }

  function renderQrModal() {
    var hasLocalServer = serverOnline && !isStaticRemoteHost();
    var url = serverInfo && serverInfo.remoteUrl
      ? serverInfo.remoteUrl
      : (hasLocalServer && IS_HTTP ? window.location.origin + '/remote.html' : '');

    if (dom.qrSvgContainer) {
      dom.qrSvgContainer.classList.toggle('is-night-dimmed', Number(state.brightness) < 65);
    }

    if (!hasLocalServer || !url) {
      dom.qrUrlText.textContent = t('qrStandaloneTitle');
      dom.qrOfflineNote.textContent = t('qrStandaloneDesc');
      dom.qrOfflineNote.classList.remove('is-hidden');
      dom.qrSvgContainer.innerHTML = '';
      dom.qrSvgContainer.classList.add('is-hidden');
      return;
    }

    dom.qrSvgContainer.classList.remove('is-hidden');
    dom.qrUrlText.textContent = url;
    dom.qrOfflineNote.textContent = t('qrWifiTips');
    dom.qrOfflineNote.classList.remove('is-hidden');

    if (window.CozyQR && typeof window.CozyQR.renderSvg === 'function') {
      try {
        dom.qrSvgContainer.innerHTML = window.CozyQR.renderSvg(url, { size: 220, margin: 2 });
      } catch (_err) {
        dom.qrSvgContainer.textContent = url;
      }
    } else {
      dom.qrSvgContainer.innerHTML = '<div style="color:#12151C;font-size:13px;font-weight:600;padding:12px;text-align:center;">' + url + '</div>';
    }
  }

  function renderClock() {
    if (!dom.clock) return;
    dom.clock.classList.remove('clock-off', 'clock-minimal', 'clock-card');
    dom.clock.classList.add('clock-' + (state.clockMode || 'card'));

    var now = new Date();
    var h = now.getHours();
    var m = now.getMinutes();
    var period = '';
    if (!state.clock24h) {
      period = h >= 12 ? t('clockPeriodPm') : t('clockPeriodAm');
      h = h % 12 || 12;
    }
    var hh = h < 10 ? '0' + h : String(h);
    var mm = m < 10 ? '0' + m : String(m);
    dom.clockTime.textContent = hh + ':' + mm;
    dom.clockPeriod.textContent = period;

    try {
      var locale = state.lang === 'en' ? 'en-US' : 'ru-RU';
      dom.clockDate.textContent = now.toLocaleDateString(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
      });
    } catch (_err) {
      dom.clockDate.textContent = now.toDateString();
    }

    var w = Shared.getWorldById(getActiveWorldId());
    dom.clockWorld.textContent = w ? worldName(w) : '';
  }

  function renderAll(rebuildThumbnails) {
    applyStaticI18n();
    renderTopBar();
    updateViewModeClasses();
    if (rebuildThumbnails !== false) {
      renderHeroAndQuick();
      renderCollectionDrawer();
    } else {
      updateWorldCardActiveStates();
    }
    renderMixer();
    renderSettings();
    renderClock();
    if (activeModal === 'pro') renderProPlans();
    if (activeModal === 'qr') renderQrModal();
  }

  // ---------------------------------------------------------------------------
  // View Modes, Drawer & Modals
  // ---------------------------------------------------------------------------
  function updateViewModeClasses() {
    dom.body.classList.remove('mode-menu', 'mode-drawer', 'mode-fullscreen');
    if (viewMode === 'drawer') {
      dom.body.classList.add('mode-drawer');
    } else if (viewMode === 'fullscreen' || viewMode === 'screensaver') {
      dom.body.classList.add('mode-fullscreen');
    } else {
      dom.body.classList.add('mode-menu');
    }

    var showHiddenHint = (viewMode === 'fullscreen') && !activeModal && !sleepCompleted;
    dom.hiddenHint.classList.toggle('is-hidden', !showHiddenHint);
  }

  function setViewMode(mode) {
    viewMode = mode;
    updateViewModeClasses();
    if (mode === 'drawer') {
      dom.drawer.classList.remove('is-hidden');
      dom.drawer.setAttribute('aria-hidden', 'false');
    } else {
      dom.drawer.classList.add('is-hidden');
      dom.drawer.setAttribute('aria-hidden', 'true');
    }
  }

  function openDrawer(tab) {
    lastMainFocusEl = currentFocusEl;
    setViewMode('drawer');
    switchDrawerTab(tab || activeDrawerTab || 'collection');
  }

  function closeDrawer() {
    setViewMode('menu');
    if (lastMainFocusEl && document.body.contains(lastMainFocusEl)) {
      setFocus(lastMainFocusEl);
    } else {
      focusFirstInZone('hero');
    }
  }

  function switchDrawerTab(tab) {
    activeDrawerTab = tab;
    for (var i = 0; i < dom.drawerTabs.length; i += 1) {
      var btn = dom.drawerTabs[i];
      var isAct = btn.getAttribute('data-tab') === tab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    }
    var panels = ['collection', 'mixer', 'settings'];
    for (var j = 0; j < panels.length; j += 1) {
      var panel = document.getElementById('tab-' + panels[j]);
      if (panel) panel.classList.toggle('is-active', panels[j] === tab);
    }

    var activeTabBtn = document.querySelector('.drawer-tab[data-tab="' + tab + '"]');
    if (activeTabBtn) setFocus(activeTabBtn);
  }

  function closeAllModals() {
    activeModal = null;
    dom.proModal.classList.add('is-hidden');
    dom.parentalModal.classList.add('is-hidden');
    dom.qrModal.classList.add('is-hidden');
    if (viewMode === 'drawer') {
      var tabBtn = document.querySelector('.drawer-tab.is-active');
      if (tabBtn) setFocus(tabBtn);
    } else if (lastMainFocusEl && document.body.contains(lastMainFocusEl)) {
      setFocus(lastMainFocusEl);
    } else {
      focusFirstInZone('hero');
    }
  }

  function openProModal() {
    if (viewMode === 'fullscreen' || viewMode === 'screensaver') {
      setViewMode('menu');
    }
    dom.parentalModal.classList.add('is-hidden');
    dom.qrModal.classList.add('is-hidden');
    dom.proModal.classList.remove('is-hidden');
    activeModal = 'pro';
    renderProPlans();
    var preferred = dom.proPlansGrid.querySelector('.plan-card.is-highlighted') || dom.proCloseBtn;
    setFocus(preferred);
  }

  function openParentalGate() {
    dom.proModal.classList.add('is-hidden');
    dom.qrModal.classList.add('is-hidden');
    dom.parentalModal.classList.remove('is-hidden');
    dom.parentalError.classList.add('is-hidden');
    activeModal = 'parental';

    Billing.requestParentalChallenge().then(function (challenge) {
      currentParentalChallenge = challenge;
      dom.parentalQuestion.textContent = challenge.question;
      dom.parentalOptions.innerHTML = '';

      for (var i = 0; i < challenge.options.length; i += 1) {
        (function (val) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'parental-answer-btn focusable';
          btn.textContent = String(val);
          btn.addEventListener('click', function () {
            handleParentalAnswer(val);
          });
          dom.parentalOptions.appendChild(btn);
        })(challenge.options[i]);
      }

      var firstOpt = dom.parentalOptions.querySelector('button');
      if (firstOpt) setFocus(firstOpt);
    });
  }

  function handleParentalAnswer(value) {
    if (!currentParentalChallenge) return;
    var ok = Billing.verifyParentalAnswer(currentParentalChallenge, value);
    if (!ok) {
      dom.parentalError.classList.remove('is-hidden');
      window.setTimeout(function () {
        if (activeModal === 'parental') openParentalGate();
      }, 650);
      return;
    }

    var skuId = pendingPurchaseSkuId || Shared.SKU_IDS.LIFETIME;
    Billing.unlockPro({
      skuId: skuId,
      challengeId: currentParentalChallenge.challengeId,
      answer: value
    }).then(function (res) {
      if (res && res.ok) {
        state.isPro = true;
        state.planId = res.planId || skuId;
        state.demoWorldId = null;
        state.demoEndsAt = null;
        if (pendingDemoWorldId) {
          state.worldId = pendingDemoWorldId;
          pendingDemoWorldId = null;
        }
        saveLocalState();
        stopDemoBannerLoop();
        syncEngines();
        renderAll(true);
        closeAllModals();
        showToast(t('proUnlockSuccess'), 3600);
      } else {
        showToast(t('proUnlockError'), 3200);
      }
    });
  }

  function openQrModal() {
    lastMainFocusEl = currentFocusEl;
    dom.proModal.classList.add('is-hidden');
    dom.parentalModal.classList.add('is-hidden');
    dom.qrModal.classList.remove('is-hidden');
    activeModal = 'qr';
    renderQrModal();
    setFocus(dom.qrCloseBtn);
  }

  // ---------------------------------------------------------------------------
  // World Selection & 15-Second Live Demo
  // ---------------------------------------------------------------------------
  function handleSelectWorld(world) {
    if (!world) return;
    if (!Billing.isWorldUnlocked(state, world.id)) {
      pendingDemoWorldId = world.id;
      openProModal();
      return;
    }
    applyLocalAndSync({ worldId: world.id });
    updateWorldCardActiveStates();
    if (viewMode === 'drawer') {
      closeDrawer();
    }
  }

  function pickDemoWorldId() {
    if (pendingDemoWorldId) return pendingDemoWorldId;
    return 'night-rain-train';
  }

  function startLiveDemo(worldId) {
    var targetId = worldId || pickDemoWorldId();
    pendingDemoWorldId = targetId;
    var res = applyLocalAndSync({ startDemoWorldId: targetId });
    if (!res || !res.ok) return;

    closeAllModals();
    setViewMode('fullscreen');
    updateDemoBanner();
    startDemoBannerLoop();
  }

  function stopLiveDemo(openModalAfter) {
    stopDemoBannerLoop();
    dom.demoBanner.classList.add('is-hidden');
    applyLocalAndSync({ stopDemo: true });
    if (openModalAfter) {
      openProModal();
    } else {
      setViewMode('menu');
    }
  }

  function updateDemoBanner() {
    var left = Billing.getActiveDemoSecondsLeft(state);
    if (left <= 0 || state.isPro) {
      dom.demoBanner.classList.add('is-hidden');
      return false;
    }
    dom.demoBannerText.textContent = t('demoBannerTitle', { sec: left });
    dom.demoBanner.classList.remove('is-hidden');
    return true;
  }

  function startDemoBannerLoop() {
    stopDemoBannerLoop();
    demoBannerInterval = window.setInterval(function () {
      var active = updateDemoBanner();
      renderTopBar();
      if (!active) {
        stopDemoBannerLoop();
        if (!state.isPro && state.demoWorldId) {
          applyLocalAndSync({ stopDemo: true });
          showToast(t('demoEndedToast'), 3600);
          openProModal();
        }
      }
    }, 500);
  }

  function stopDemoBannerLoop() {
    if (demoBannerInterval) {
      window.clearInterval(demoBannerInterval);
      demoBannerInterval = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Volume / Brightness Adjustments
  // ---------------------------------------------------------------------------
  function adjustMasterVolume(delta) {
    var next = Math.max(0, Math.min(100, state.masterVolume + delta));
    applyLocalAndSync({ masterVolume: next, muted: false });
  }

  function adjustChannelVolume(channelId, delta) {
    if (!state.isPro) {
      openProModal();
      return;
    }
    var cur = state.sounds && typeof state.sounds[channelId] === 'number' ? state.sounds[channelId] : 0;
    var next = Math.max(0, Math.min(100, cur + delta));
    var patch = { sounds: {} };
    patch.sounds[channelId] = next;
    applyLocalAndSync(patch);
  }

  function adjustBrightness(delta) {
    var next = Math.max(20, Math.min(100, state.brightness + delta));
    applyLocalAndSync({ brightness: next });
  }

  function toggleFullscreen() {
    if (viewMode !== 'fullscreen') {
      setViewMode('fullscreen');
    } else {
      setViewMode('menu');
      focusFirstInZone('hero');
    }

    // Also try native browser fullscreen if user clicked the top-bar button
    var docEl = document.documentElement;
    if (!document.fullscreenElement && docEl && typeof docEl.requestFullscreen === 'function') {
      docEl.requestFullscreen().catch(function () {
        // Gracefully remain in CSS clean fullscreen mode
      });
    }
  }

  function updateSleepCurtain(active) {
    dom.sleepCurtain.classList.toggle('is-hidden', !active);
    dom.sleepCurtainLabel.textContent = active ? t('toastSleepDone') : '';
  }

  // ---------------------------------------------------------------------------
  // Deterministic Spatial + Zone D-Pad Focus Manager
  // ---------------------------------------------------------------------------
  function getActiveFocusContainer() {
    if (activeModal === 'parental') return dom.parentalModal;
    if (activeModal === 'pro') return dom.proModal;
    if (activeModal === 'qr') return dom.qrModal;
    if (viewMode === 'drawer') return dom.drawer;
    return dom.mainMenu;
  }

  function getFocusableElements(container) {
    if (!container) return [];
    var all = container.querySelectorAll('.focusable');
    var out = [];
    for (var i = 0; i < all.length; i += 1) {
      var el = all[i];
      if (el.disabled || el.offsetParent === null) continue;
      out.push(el);
    }
    return out;
  }

  function setFocus(el) {
    if (!el) return;
    if (currentFocusEl && currentFocusEl !== el) {
      currentFocusEl.classList.remove('is-focused');
    }
    currentFocusEl = el;
    el.classList.add('is-focused');
    try {
      el.focus({ preventScroll: true });
    } catch (_err) {
      try { el.focus(); } catch (_err2) {}
    }
    if (typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      } catch (_err3) {}
    }
  }

  function focusFirstInZone(zoneName) {
    var el = document.querySelector('[data-zone="' + zoneName + '"].focusable');
    if (el) setFocus(el);
  }

  function moveSpatialFocus(dir) {
    var container = getActiveFocusContainer();
    var items = getFocusableElements(container);
    if (!items.length) return;

    if (!currentFocusEl || items.indexOf(currentFocusEl) === -1) {
      setFocus(items[0]);
      return;
    }

    var curRect = currentFocusEl.getBoundingClientRect();
    var cx = curRect.left + curRect.width / 2;
    var cy = curRect.top + curRect.height / 2;

    var best = null;
    var bestScore = Infinity;

    for (var i = 0; i < items.length; i += 1) {
      var cand = items[i];
      if (cand === currentFocusEl) continue;
      var r = cand.getBoundingClientRect();
      var tx = r.left + r.width / 2;
      var ty = r.top + r.height / 2;
      var dx = tx - cx;
      var dy = ty - cy;

      if (dir === 'left' && dx >= -4) continue;
      if (dir === 'right' && dx <= 4) continue;
      if (dir === 'up' && dy >= -4) continue;
      if (dir === 'down' && dy <= 4) continue;

      var primary = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
      var secondary = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      var score = primary + secondary * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (best) {
      setFocus(best);
    }
  }

  function handleBackAction() {
    if (sleepCompleted) {
      sleepCompleted = false;
      updateSleepCurtain(false);
      if (audioEngine) audioEngine.setSleepFade(1);
      setViewMode('menu');
      return;
    }

    if (activeModal) {
      closeAllModals();
      return;
    }

    if (state.demoWorldId && !state.isPro) {
      stopLiveDemo(false);
      return;
    }

    if (viewMode === 'drawer') {
      closeDrawer();
      return;
    }

    if (viewMode === 'menu') {
      setViewMode('fullscreen');
      backExitArmedAt = Date.now();
      return;
    }

    // In fullscreen mode: double back hints exit on TV platforms
    if (Date.now() - backExitArmedAt < 2500) {
      if (window.tizen && window.tizen.application) {
        try {
          window.tizen.application.getCurrentApplication().exit();
          return;
        } catch (_err) {}
      }
      if (window.webOS && typeof window.webOS.platformBack === 'function') {
        try {
          window.webOS.platformBack();
          return;
        } catch (_err2) {}
      }
    }
    backExitArmedAt = Date.now();
    showToast(t('toastExitHint'), 2200);
  }

  function handleKeyDown(ev) {
    unlockAudioOnGesture();

    var code = ev.keyCode || ev.which || 0;
    var key = ev.key || '';

    // Tizen Back (10009), webOS Back (461), Escape, Backspace
    if (code === 10009 || code === 461 || key === 'Escape' || key === 'Backspace' || key === 'GoBack') {
      ev.preventDefault();
      handleBackAction();
      return;
    }

    if (sleepCompleted) {
      ev.preventDefault();
      sleepCompleted = false;
      updateSleepCurtain(false);
      if (audioEngine) audioEngine.setSleepFade(1);
      setViewMode('menu');
      return;
    }

    // If clean fullscreen/screensaver, any directional/OK press reveals menu
    if ((viewMode === 'fullscreen' || viewMode === 'screensaver') && !activeModal) {
      if (key === 'Enter' || key === ' ' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
        ev.preventDefault();
        setViewMode('menu');
        focusFirstInZone('hero');
      }
      return;
    }

    // Left / Right adjust focused TV sliders smoothly
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && currentFocusEl) {
      var delta = key === 'ArrowRight' ? 5 : -5;
      if (currentFocusEl === dom.mixerMasterSlider) {
        ev.preventDefault();
        adjustMasterVolume(delta);
        return;
      }
      if (currentFocusEl === dom.brightnessSlider) {
        ev.preventDefault();
        adjustBrightness(delta);
        return;
      }
      var chId = currentFocusEl.getAttribute('data-mixer-channel');
      if (chId) {
        ev.preventDefault();
        adjustChannelVolume(chId, delta);
        return;
      }
    }

    if (key === 'ArrowLeft') {
      ev.preventDefault();
      moveSpatialFocus('left');
    } else if (key === 'ArrowRight') {
      ev.preventDefault();
      moveSpatialFocus('right');
    } else if (key === 'ArrowUp') {
      ev.preventDefault();
      moveSpatialFocus('up');
    } else if (key === 'ArrowDown') {
      ev.preventDefault();
      moveSpatialFocus('down');
    } else if (key === 'Enter' || key === ' ') {
      if (currentFocusEl && typeof currentFocusEl.click === 'function') {
        ev.preventDefault();
        currentFocusEl.click();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Timers: Clock, Focus HUD, Sleep Fade (Evening Ritual), World Sequencer
  // ---------------------------------------------------------------------------
  function renderFocusHud(now) {
    if (!dom.focusHudPill) return;
    if (!state.focusMode || state.focusMode === 'off' || !state.focusEndsAt) {
      dom.focusHudPill.classList.add('is-hidden');
      return;
    }
    var remSec = Math.max(0, Math.ceil((state.focusEndsAt - now) / 1000));
    var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    var ss = String(remSec % 60).padStart(2, '0');
    var label = state.focusPhase === 'break' ? t('focusPhaseBreak') : t('focusPhaseWork');
    dom.focusHudPill.textContent = label + ' ' + mm + ':' + ss;
    dom.focusHudPill.classList.remove('is-hidden');
  }

  function startBackgroundTimers() {
    window.setInterval(function () {
      var now = Date.now();
      renderClock();
      renderTopBar();

      // Pomodoro / Focus timer tick & transition chime
      if (typeof Shared.computeFocusTick === 'function') {
        var tick = Shared.computeFocusTick(state, now);
        if (tick && tick.transitioned) {
          state.focusPhase = tick.focusPhase;
          state.focusEndsAt = tick.focusEndsAt;
          if (audioEngine && typeof audioEngine.playFocusChime === 'function') {
            audioEngine.playFocusChime(tick.focusPhase);
          }
          saveLocalState();
          applyLocalAndSync({ focusPhase: tick.focusPhase, focusEndsAt: tick.focusEndsAt });
        }
      }
      renderFocusHud(now);

      // Sleep timer gradual fade-out: 10 min (or 25% of total sleep) with Evening Ritual, else 60s
      if (state.sleepEndsAt) {
        var remaining = state.sleepEndsAt - now;
        if (remaining <= 0) {
          if (!sleepCompleted) {
            sleepCompleted = true;
            if (audioEngine) audioEngine.setSleepFade(0);
            updateSleepCurtain(true);
            state.sleepTimerMinutes = 0;
            state.sleepEndsAt = null;
            saveLocalState();
          }
        } else {
          var totalSleepMs = (Number(state.sleepTimerMinutes) || 0) * 60000;
          var fadeWindowMs = state.eveningRitual
            ? Math.min(600000, totalSleepMs > 0 ? totalSleepMs * 0.25 : 600000)
            : 60000;
          var fadeFactor = fadeWindowMs > 0 && remaining < fadeWindowMs
            ? Math.max(0.02, remaining / fadeWindowMs)
            : 1;
          if (audioEngine) audioEngine.setSleepFade(fadeFactor);
          if (dom.nightlight && state.eveningRitual) {
            var baseDim = Math.max(0, (100 - state.brightness) / 100) * 0.42;
            var ritualExtra = (1 - fadeFactor) * 0.58;
            dom.nightlight.style.backgroundColor = 'rgba(18, 12, 6, ' + Math.min(0.92, baseDim + ritualExtra).toFixed(3) + ')';
          }
        }
      } else if (audioEngine && !sleepCompleted) {
        audioEngine.setSleepFade(1);
      }

      // World sequencer auto-rotation (Pro only, honors sequencerPool)
      if (state.isPro && state.sequencerMinutes > 0 && !state.demoWorldId) {
        var intervalMs = state.sequencerMinutes * 60000;
        if (now - sequencerLastSwitchAt >= intervalMs) {
          sequencerLastSwitchAt = now;
          var favList = Array.isArray(state.favorites) ? state.favorites : [];
          var pool = (state.sequencerPool === 'favorites' && favList.length > 0)
            ? Shared.WORLDS.filter(function (w) { return favList.indexOf(w.id) !== -1; })
            : Shared.WORLDS;
          if (pool.length === 0) pool = Shared.WORLDS;
          var idx = -1;
          for (var i = 0; i < pool.length; i += 1) {
            if (pool[i].id === state.worldId) {
              idx = i;
              break;
            }
          }
          var nextWorld = pool[(idx + 1) % pool.length];
          if (nextWorld) {
            applyLocalAndSync({ worldId: nextWorld.id });
          }
        }
      }
    }, 1000);

    // Sync clock position smoothly with voxel OLED Pixel Orbit
    function syncOrbitClock() {
      if (voxelRenderer && dom.clock) {
        var off = voxelRenderer.getOrbitOffset();
        if (off) {
          dom.clock.style.transform = 'translate3d(' + off.x.toFixed(1) + 'px,' + off.y.toFixed(1) + 'px,0)';
        }
      }
      orbitSyncRaf = window.requestAnimationFrame(syncOrbitClock);
    }
    orbitSyncRaf = window.requestAnimationFrame(syncOrbitClock);
  }

  // ---------------------------------------------------------------------------
  // Event Wiring
  // ---------------------------------------------------------------------------
  function bindEvents() {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('tizenhwkey', function (ev) {
      if (ev && ev.keyName === 'back') {
        handleBackAction();
      }
    });
    window.addEventListener('resize', function () {
      if (voxelRenderer) voxelRenderer.resize();
    });
    document.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
    document.addEventListener('focusin', function (ev) {
      if (ev.target && ev.target.classList && ev.target.classList.contains('focusable')) {
        if (currentFocusEl && currentFocusEl !== ev.target) {
          currentFocusEl.classList.remove('is-focused');
        }
        currentFocusEl = ev.target;
        ev.target.classList.add('is-focused');
      }
    });

    dom.btnQr.addEventListener('click', openQrModal);
    dom.btnMenu.addEventListener('click', function () { openDrawer('collection'); });
    dom.btnFullscreen.addEventListener('click', toggleFullscreen);
    dom.btnAllWorlds.addEventListener('click', function () { openDrawer('collection'); });

    dom.drawerBackdrop.addEventListener('click', closeDrawer);
    dom.drawerCloseBtn.addEventListener('click', closeDrawer);

    for (var i = 0; i < dom.drawerTabs.length; i += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          switchDrawerTab(btn.getAttribute('data-tab'));
        });
      })(dom.drawerTabs[i]);
    }

    dom.mixerMasterSlider.addEventListener('click', function (ev) {
      unlockAudioOnGesture();
      var rect = dom.mixerMasterSlider.getBoundingClientRect();
      if (rect.width > 0 && ev.clientX > 0) {
        var pct = Math.max(0, Math.min(100, Math.round(((ev.clientX - rect.left) / rect.width) * 100)));
        applyLocalAndSync({ masterVolume: pct, muted: false });
      } else {
        adjustMasterVolume(10);
      }
    });

    dom.mixerMuteBtn.addEventListener('click', function () {
      unlockAudioOnGesture();
      var nextMuted = !state.muted;
      applyLocalAndSync({ muted: nextMuted });
      showToast(nextMuted ? t('toastAudioOff') : t('toastAudioOn'));
    });

    dom.mixerDemoBtn.addEventListener('click', function () { startLiveDemo('night-rain-train'); });
    dom.mixerUnlockBtn.addEventListener('click', openProModal);

    dom.brightnessSlider.addEventListener('click', function (ev) {
      var rect = dom.brightnessSlider.getBoundingClientRect();
      if (rect.width > 0 && ev.clientX > 0) {
        var pct = Math.max(20, Math.min(100, Math.round(20 + ((ev.clientX - rect.left) / rect.width) * 80)));
        applyLocalAndSync({ brightness: pct });
      } else {
        adjustBrightness(10);
      }
    });

    var clockChips = document.querySelectorAll('[data-clock-mode]');
    for (var c = 0; c < clockChips.length; c += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ clockMode: el.getAttribute('data-clock-mode') });
        });
      })(clockChips[c]);
    }

    var fmtChips = document.querySelectorAll('[data-clock-24h]');
    for (var f = 0; f < fmtChips.length; f += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ clock24h: el.getAttribute('data-clock-24h') === 'true' });
        });
      })(fmtChips[f]);
    }

    var oledChips = document.querySelectorAll('[data-oled-orbit]');
    for (var o = 0; o < oledChips.length; o += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ oledOrbit: el.getAttribute('data-oled-orbit') === 'true' });
        });
      })(oledChips[o]);
    }

    var eveningChips = document.querySelectorAll('[data-evening-ritual]');
    for (var ev = 0; ev < eveningChips.length; ev += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ eveningRitual: el.getAttribute('data-evening-ritual') === 'true' });
          renderSettingsDrawer();
        });
      })(eveningChips[ev]);
    }

    var langChips = document.querySelectorAll('[data-lang]');
    for (var l = 0; l < langChips.length; l += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ lang: el.getAttribute('data-lang') });
          renderAll(true);
        });
      })(langChips[l]);
    }

    var regChips = document.querySelectorAll('[data-region]');
    for (var r = 0; r < regChips.length; r += 1) {
      (function (el) {
        el.addEventListener('click', function () {
          applyLocalAndSync({ region: el.getAttribute('data-region') });
        });
      })(regChips[r]);
    }

    dom.settingsProBtn.addEventListener('click', openProModal);
    dom.demoUnlockBtn.addEventListener('click', function () {
      stopDemoBannerLoop();
      openProModal();
    });
    dom.demoCloseBtn.addEventListener('click', function () { stopLiveDemo(false); });

    dom.proCloseBtn.addEventListener('click', closeAllModals);
    dom.proDemoBtn.addEventListener('click', function () { startLiveDemo(pickDemoWorldId()); });
    dom.proRestoreBtn.addEventListener('click', function () {
      Billing.restorePurchases().then(function (res) {
        if (res && res.ok && (res.isPro || res.restored)) {
          state.isPro = true;
          state.planId = res.planId || state.planId || Shared.SKU_IDS.LIFETIME;
          saveLocalState();
          syncEngines();
          renderAll(true);
          closeAllModals();
          showToast(t('proRestoreSuccess'), 3200);
        } else {
          showToast(t('proRestoreEmpty'), 2800);
        }
      });
    });

    dom.parentalCancelBtn.addEventListener('click', closeAllModals);
    dom.qrCloseBtn.addEventListener('click', closeAllModals);

    dom.sleepCurtain.addEventListener('click', function () {
      if (sleepCompleted) {
        sleepCompleted = false;
        updateSleepCurtain(false);
        if (audioEngine) audioEngine.setSleepFade(1);
        setViewMode('menu');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Init & Public Native Bridge API
  // ---------------------------------------------------------------------------
  function initServiceWorker() {
    if (IS_HTTP && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // Offline shell caching is best-effort
      });
    }
  }

  function init() {
    cacheDom();

    voxelRenderer = VoxelEngine.createRenderer(dom.voxelCanvas, {
      worldId: getActiveWorldId(),
      timeOfDay: getEffectiveTimeOfDay(),
      brightness: state.brightness,
      oledOrbit: state.oledOrbit
    });
    voxelRenderer.start();

    audioEngine = AudioEngineMod.createAudioEngine();
    syncEngines();

    bindEvents();
    renderAll(true);

    if (viewMode !== 'screensaver') {
      focusFirstInZone('hero');
    }

    startBackgroundTimers();
    connectServerIfAvailable();
    initServiceWorker();
  }

  function parseBridgePayload(raw) {
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw);
      } catch (_err) {
        return null;
      }
    }
    return raw && typeof raw === 'object' ? raw : null;
  }

  window.__setLanRemoteInfo = function (infoRaw) {
    var info = parseBridgePayload(infoRaw);
    if (!info) return;
    var ip = info.ip || info.lanIp || '127.0.0.1';
    serverInfo = {
      ok: true,
      lanIp: ip,
      ip: ip,
      port: info.port || 3838,
      remoteUrl: info.url || info.remoteUrl || ('http://' + ip + ':' + (info.port || 3838) + '/remote'),
      platform: info.platform || 'android-tv'
    };
    serverOnline = true;
    if (activeModal === 'qr') {
      renderQrModal();
    }
  };

  window.__onRemoteStateUpdate = function (incomingRaw) {
    var incoming = parseBridgePayload(incomingRaw);
    if (!incoming) return;
    var nextState = incoming.state && typeof incoming.state === 'object' ? incoming.state : incoming;
    if (nextState && typeof nextState === 'object') {
      mergeExternalState(nextState);
    }
  };

  window.__onAndroidBillingEvent = function (evtRaw) {
    var evt = parseBridgePayload(evtRaw);
    if (!evt) return;
    if ((evt.type === 'purchased' || evt.type === 'restored') && evt.payload && evt.payload.isPro) {
      state.isPro = true;
      state.planId = evt.payload.skuId || evt.payload.planId || Shared.SKU_IDS.LIFETIME;
      state.demoWorldId = null;
      state.demoEndsAt = null;
      saveLocalState();
      stopDemoBannerLoop();
      syncEngines();
      renderAll(true);
      closeAllModals();
      try {
        if (window.AndroidNative && typeof window.AndroidNative.syncTvState === 'function') {
          window.AndroidNative.syncTvState(JSON.stringify(state));
        }
      } catch (_err) {
        // Ignore native bridge sync errors
      }
      showToast(evt.type === 'restored' ? t('proRestoreSuccess') : t('proUnlockedToast'), 3600);
    }
  };

  window.CozyTVApp = {
    applyExternalState: function (externalState) {
      mergeExternalState(externalState);
    },
    getState: function () {
      return Object.assign({}, state);
    },
    openProModal: openProModal,
    openQrModal: openQrModal,
    openDrawer: openDrawer,
    setFullscreen: function (enabled) {
      setViewMode(enabled ? 'fullscreen' : 'menu');
    },
    destroy: function () {
      stopDemoBannerLoop();
      if (orbitSyncRaf) window.cancelAnimationFrame(orbitSyncRaf);
      if (eventSource) {
        try { eventSource.close(); } catch (_err) {}
      }
      if (voxelRenderer) voxelRenderer.destroy();
      if (audioEngine) audioEngine.destroy();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
