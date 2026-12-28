(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.CozyShared = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const APP_META = Object.freeze({
    name: 'Cozy Voxel Worlds TV',
    shortName: 'Cozy Voxel',
    appId: 'com.cozyvoxel.worlds',
    version: '1.0.0',
    defaultPort: 3838,
    supportEmail: 'support@cozyvoxel.tv',
    storageKey: 'cozy_voxel_state_v1'
  });

  const SOUND_CHANNELS = Object.freeze([
    { id: 'fire', labelRu: 'Костёр', labelEn: 'Campfire', icon: 'fire', color: '#f59e0b' },
    { id: 'rain', labelRu: 'Дождь', labelEn: 'Rain', icon: 'rain', color: '#60a5fa' },
    { id: 'wind', labelRu: 'Ветер', labelEn: 'Wind', icon: 'wind', color: '#a7f3d0' },
    { id: 'stream', labelRu: 'Ручей', labelEn: 'Stream', icon: 'stream', color: '#38bdf8' },
    { id: 'waves', labelRu: 'Волны', labelEn: 'Waves', icon: 'waves', color: '#2dd4bf' },
    { id: 'whitenoise', labelRu: 'Белый шум', labelEn: 'White Noise', icon: 'whitenoise', color: '#cbd5e1' }
  ]);

  const SOUND_CHANNEL_IDS = Object.freeze(SOUND_CHANNELS.map(function (c) { return c.id; }));

  const TIME_MODES = Object.freeze([
    { id: 'morning', labelRu: 'Утро', labelEn: 'Morning', icon: 'morning', pro: false },
    { id: 'day', labelRu: 'День', labelEn: 'Day', icon: 'day', pro: false },
    { id: 'sunset', labelRu: 'Закат', labelEn: 'Sunset', icon: 'sunset', pro: false },
    { id: 'night', labelRu: 'Ночь', labelEn: 'Night', icon: 'night', pro: false },
    { id: 'auto', labelRu: 'Авто', labelEn: 'Auto', icon: 'auto', pro: true }
  ]);

  const TIME_MODE_IDS = Object.freeze(TIME_MODES.map(function (t) { return t.id; }));
  const SEASONS = Object.freeze(['auto', 'spring', 'summer', 'autumn', 'winter']);
  const WEATHER_MODES = Object.freeze(['auto', 'clear', 'rain', 'snow', 'fog']);
  const FOCUS_OPTIONS = Object.freeze(['off', '25_5', '50_10']);
  const FOCUS_PHASES = Object.freeze(['work', 'break']);
  const SLEEP_OPTIONS = Object.freeze([0, 15, 30, 60, 120]);
  const SEQUENCER_OPTIONS = Object.freeze([0, 3, 5, 10, 15]);
  const SEQUENCER_POOLS = Object.freeze(['all', 'favorites']);
  const CLOCK_MODES = Object.freeze(['off', 'minimal', 'card']);
  const SUPPORTED_LANGS = Object.freeze(['ru', 'en']);

  const SKU_IDS = Object.freeze({
    MONTHLY: 'cozy_pro_monthly',
    YEARLY: 'cozy_pro_yearly',
    LIFETIME: 'cozy_pro_lifetime'
  });

  const PRICING_REGIONS = Object.freeze({
    cis: Object.freeze({
      id: 'cis',
      labelRu: 'СНГ и развивающиеся рынки',
      labelEn: 'CIS & Emerging Markets',
      currency: 'USD',
      symbol: '$',
      monthlyPriceUsd: 1.99,
      yearlyPriceUsd: 9.99,
      lifetimePriceUsd: 12.99,
      monthlyDisplay: '$1.99',
      yearlyDisplay: '$9.99',
      lifetimeDisplay: '$12.99',
      yearlySavingsPercent: 58
    }),
    us: Object.freeze({
      id: 'us',
      labelRu: 'США / Глобальный',
      labelEn: 'United States / Global',
      currency: 'USD',
      symbol: '$',
      monthlyPriceUsd: 1.99,
      yearlyPriceUsd: 9.99,
      lifetimePriceUsd: 14.99,
      monthlyDisplay: '$1.99',
      yearlyDisplay: '$9.99',
      lifetimeDisplay: '$14.99',
      yearlySavingsPercent: 58
    }),
    eu: Object.freeze({
      id: 'eu',
      labelRu: 'Европа (EUR)',
      labelEn: 'Europe (EUR)',
      currency: 'EUR',
      symbol: '€',
      monthlyPriceUsd: 1.99,
      yearlyPriceUsd: 9.99,
      lifetimePriceUsd: 14.99,
      monthlyDisplay: '€1.99',
      yearlyDisplay: '€9.99',
      lifetimeDisplay: '€14.99',
      yearlySavingsPercent: 58
    }),
    plus: Object.freeze({
      id: 'plus',
      labelRu: 'Tier-1 Plus (AU/CA/UK/CH)',
      labelEn: 'Tier-1 Plus Markets',
      currency: 'USD',
      symbol: '$',
      monthlyPriceUsd: 1.99,
      yearlyPriceUsd: 9.99,
      lifetimePriceUsd: 16.99,
      monthlyDisplay: '$1.99',
      yearlyDisplay: '$9.99',
      lifetimeDisplay: '$16.99',
      yearlySavingsPercent: 58
    })
  });

  const WORLDS = Object.freeze([
    {
      id: 'campfire-village',
      free: true,
      featured: true,
      category: 'village',
      accent: '#f59e0b',
      skyHint: 'twilight-amber',
      nameRu: 'Уютная деревня у костра',
      nameEn: 'Cozy Campfire Village',
      subtitleRu: 'Тёплые фонари, домики и треск дров',
      subtitleEn: 'Warm lanterns, timber cottages & crackling embers',
      descriptionRu: 'Тихая воксельная деревня на опушке леса с мерцающим костром, дымом из труб и мягким светом окон.',
      descriptionEn: 'A peaceful original voxel village at dusk with a glowing campfire, rising chimney smoke, and lantern-lit windows.',
      defaultSounds: Object.freeze({ fire: 75, wind: 20 })
    },
    {
      id: 'floating-waterfall',
      free: true,
      featured: true,
      category: 'nature',
      accent: '#38bdf8',
      skyHint: 'azure-mist',
      nameRu: 'Парящий остров с водопадом',
      nameEn: 'Floating Waterfall Island',
      subtitleRu: 'Облачный утёс и каскад чистой воды',
      subtitleEn: 'Skyborne cliffside with cascading crystal water',
      descriptionRu: 'Уединённый остров среди медленных облаков, с которого срывается прозрачный водопад под шум бриза.',
      descriptionEn: 'A serene voxel sanctuary drifting among slow clouds as a shimmering waterfall spills into the misty sky.',
      defaultSounds: Object.freeze({ stream: 70, wind: 30 })
    },
    {
      id: 'sakura-garden',
      free: true,
      featured: true,
      category: 'zen',
      accent: '#f472b6',
      skyHint: 'blossom-dusk',
      nameRu: 'Японский сад с сакурой',
      nameEn: 'Sakura Zen Garden',
      subtitleRu: 'Лепестки над прудом и каменные фонари',
      subtitleEn: 'Drifting petals, koi pond & stone lanterns',
      descriptionRu: 'Спокойный сад с цветущей сакурой, деревянным мостиком, плавным течением ручья и мягким сиянием фонарей.',
      descriptionEn: 'A tranquil voxel zen garden with falling sakura blossoms, an arched footbridge, and softly glowing stone lanterns.',
      defaultSounds: Object.freeze({ stream: 55, wind: 25 })
    },
    {
      id: 'night-rain-train',
      free: false,
      featured: true,
      category: 'cozy',
      accent: '#60a5fa',
      skyHint: 'indigo-rain',
      nameRu: 'Ночной воксельный поезд под дождём',
      nameEn: 'Night Voxel Rain Train',
      subtitleRu: 'Тёплое купе, капли на стекле и ритм рельсов',
      subtitleEn: 'Warm cabin glow, raindrop glass & gentle rail hum',
      descriptionRu: 'Атмосферный ночной состав мчится сквозь сосновый лес под мерный стук колёс и шёпот дождя по окнам.',
      descriptionEn: 'An atmospheric night train gliding past misty voxel pines while steady rain streaks across amber-lit windows.',
      defaultSounds: Object.freeze({ rain: 75, whitenoise: 20 })
    },
    {
      id: 'coral-reef',
      free: false,
      featured: false,
      category: 'water',
      accent: '#2dd4bf',
      skyHint: 'deep-aqua',
      nameRu: 'Подводный коралловый риф',
      nameEn: 'Underwater Coral Reef',
      subtitleRu: 'Лучи солнца, пузырьки и яркие кораллы',
      subtitleEn: 'Sunbeams, drifting bubbles & glowing reef spires',
      descriptionRu: 'Медитативный подводный мир с покачивающимися водорослями, стайками светящихся рыбок и мягким светом с поверхности.',
      descriptionEn: 'A soothing underwater voxel sanctuary where sunbeams shimmer over pastel corals, bubbles, and gentle currents.',
      defaultSounds: Object.freeze({ waves: 65, stream: 30 })
    },
    {
      id: 'mountain-cabin',
      free: false,
      featured: false,
      category: 'cozy',
      accent: '#fbbf24',
      skyHint: 'frost-night',
      nameRu: 'Зимняя хижина в горах',
      nameEn: 'Winter Mountain Cabin',
      subtitleRu: 'Падающий снег, ели и камин внутри',
      subtitleEn: 'Soft snowfall, pine ridges & warm hearthlight',
      descriptionRu: 'Снежная долина высоко в горах, где деревянная хижина сияет тёплым янтарным светом посреди зимней тишины.',
      descriptionEn: 'A snow-blanketed alpine valley where a cozy timber cabin radiates amber warmth beneath softly falling snow.',
      defaultSounds: Object.freeze({ fire: 65, wind: 45 })
    },
    {
      id: 'cyber-lofi-room',
      free: false,
      featured: false,
      category: 'urban',
      accent: '#c084fc',
      skyHint: 'neon-drizzle',
      nameRu: 'Кибер-лоуфай комната',
      nameEn: 'Cyber-LoFi Rooftop Room',
      subtitleRu: 'Тёплый неон, окно с дождём и винил',
      subtitleEn: 'Soft neon skyline, rainy window & vinyl warmth',
      descriptionRu: 'Уютная мансарда с панорамным окном на дождливый город, комнатными растениями и мягкой подсветкой.',
      descriptionEn: 'A calm rooftop studio overlooking a rain-washed pastel skyline, glowing gently with warm lamps and potted plants.',
      defaultSounds: Object.freeze({ rain: 70, whitenoise: 15 })
    },
    {
      id: 'space-station',
      free: false,
      featured: false,
      category: 'sci-fi',
      accent: '#818cf8',
      skyHint: 'orbital-indigo',
      nameRu: 'Космическая станция',
      nameEn: 'Orbital Botanical Station',
      subtitleRu: 'Купол с растениями над синей планетой',
      subtitleEn: 'Glass biodome overlooking a quiet blue horizon',
      descriptionRu: 'Орбитальная оранжерея в тишине космоса с мягким гулом систем, мерцающими звёздами и зеленью под куполом.',
      descriptionEn: 'A serene voxel biodome drifting in low orbit, filled with lush greenery against a panoramic starfield.',
      defaultSounds: Object.freeze({ whitenoise: 55, wind: 15 })
    },
    {
      id: 'lighthouse-cove',
      free: false,
      featured: false,
      category: 'water',
      accent: '#38bdf8',
      skyHint: 'sea-fog',
      nameRu: 'Маяк в туманной бухте',
      nameEn: 'Misty Lighthouse Cove',
      subtitleRu: 'Вращающийся луч, скалы и прибой',
      subtitleEn: 'Sweeping beacon, basalt cliffs & coastal surf',
      descriptionRu: 'Каменный маяк возвышается над спокойной бухтой, рассекая вечерний туман ровным тёплым лучом света.',
      descriptionEn: 'A classic cliffside voxel lighthouse sweeps a steady golden beam across rolling waves and drifting sea mist.',
      defaultSounds: Object.freeze({ waves: 75, wind: 35 })
    },
    {
      id: 'desert-oasis',
      free: false,
      featured: false,
      category: 'nature',
      accent: '#f59e0b',
      skyHint: 'starlit-dune',
      nameRu: 'Звёздный оазис в пустыне',
      nameEn: 'Starlit Desert Oasis',
      subtitleRu: 'Пальмы, тихий пруд и ясное небо',
      subtitleEn: 'Palms, mirror pool & endless desert stars',
      descriptionRu: 'Тёплая пустынная ночь у костра среди дюн, где зеркальная вода оазиса отражает тысячи ярких звёзд.',
      descriptionEn: 'A quiet desert night among sculpted dunes where palm silhouettes frame a glowing campfire and star-filled pool.',
      defaultSounds: Object.freeze({ fire: 50, wind: 35 })
    },
    {
      id: 'autumn-windmill',
      free: false,
      featured: false,
      category: 'village',
      accent: '#fb923c',
      skyHint: 'amber-harvest',
      nameRu: 'Осенняя мельница в долине',
      nameEn: 'Autumn Windmill Valley',
      subtitleRu: 'Золотая листва, речка и вращающиеся крылья',
      subtitleEn: 'Golden foliage, gentle creek & turning sails',
      descriptionRu: 'Уютная долина в красках поздней осени: старая мельница неспешно крутит лопасти над ручьём под шёпот ветра.',
      descriptionEn: 'An idyllic autumn hillside where a wooden voxel windmill turns slowly above rustling amber leaves and a winding creek.',
      defaultSounds: Object.freeze({ wind: 45, stream: 50 })
    },
    {
      id: 'crystal-cavern',
      free: false,
      featured: false,
      category: 'nature',
      accent: '#67e8f9',
      skyHint: 'bioluminescent',
      nameRu: 'Кристальная подземная река',
      nameEn: 'Glowing Crystal Cavern',
      subtitleRu: 'Светящиеся друзы и зеркальное течение',
      subtitleEn: 'Bioluminescent clusters & tranquil echo stream',
      descriptionRu: 'Просторный грот, освещённый мягким бирюзовым и лавандовым сиянием кристаллов над тихой подземной рекой.',
      descriptionEn: 'A hushed subterranean cavern illuminated by soft turquoise and violet crystal formations above a mirror-calm stream.',
      defaultSounds: Object.freeze({ stream: 65, whitenoise: 15 })
    },
    {
      id: 'cloud-observatory',
      free: false,
      featured: false,
      category: 'sci-fi',
      accent: '#eab308',
      skyHint: 'golden-stratosphere',
      nameRu: 'Облачная обсерватория',
      nameEn: 'Brass Cloud Observatory',
      subtitleRu: 'Телескоп над облаками и звёздная карта',
      subtitleEn: 'Brass dome above the cloud sea & drifting stars',
      descriptionRu: 'Изящная обсерватория на вершине над облачным морем с тёплыми лампами, латунным куполом и свежим ветром.',
      descriptionEn: 'A peaceful hilltop observatory rising above a sea of clouds with warm brass accents, open shutters, and crisp high-altitude wind.',
      defaultSounds: Object.freeze({ wind: 55, whitenoise: 20 })
    },
    {
      id: 'greenhouse-rain',
      free: false,
      featured: false,
      category: 'cozy',
      accent: '#4ade80',
      skyHint: 'botanical-storm',
      nameRu: 'Дождливая оранжерея',
      nameEn: 'Botanical Rain Conservatory',
      subtitleRu: 'Стеклянная крыша, папоротники и тепло внутри',
      subtitleEn: 'Glass canopy, lush ferns & warm indoor glow',
      descriptionRu: 'Капли дождя ритмично стучат по стеклянному куполу оранжереи, пока внутри царят тепло, зелень и спокойствие.',
      descriptionEn: 'Gentle rain patters across a vaulted glass roof while warm lantern light illuminates terraced ferns and mossy paths inside.',
      defaultSounds: Object.freeze({ rain: 80, fire: 25 })
    }
  ]);

  const FEATURED_WORLD_IDS = Object.freeze([
    'campfire-village',
    'floating-waterfall',
    'sakura-garden',
    'night-rain-train'
  ]);

  const QUICK_SCENE_IDS = Object.freeze([
    'sakura-garden',
    'mountain-cabin',
    'cyber-lofi-room',
    'coral-reef',
    'space-station'
  ]);

  const DEFAULT_STATE = Object.freeze({
    worldId: 'campfire-village',
    timeOfDay: 'night',
    season: 'auto',
    weatherOverride: 'auto',
    eveningRitual: false,
    favorites: Object.freeze([]),
    sequencerPool: 'all',
    focusMode: 'off',
    focusEndsAt: null,
    focusPhase: 'work',
    lockSoundMix: false,
    soundPresets: Object.freeze([]),
    clockMode: 'card',
    clock24h: true,
    brightness: 92,
    oledOrbit: true,
    sleepTimerMinutes: 0,
    sleepEndsAt: null,
    sequencerMinutes: 0,
    masterVolume: 70,
    muted: false,
    sounds: Object.freeze({
      fire: 75,
      rain: 0,
      wind: 20,
      stream: 0,
      waves: 0,
      whitenoise: 0
    }),
    lang: 'ru',
    region: 'cis',
    isPro: false,
    planId: 'free',
    demoWorldId: null,
    demoEndsAt: null,
    updatedAt: 0
  });

  const DANGEROUS_KEYS = Object.freeze(['__proto__', 'constructor', 'prototype']);

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  }

  function sanitizeObject(raw) {
    if (!isPlainObject(raw)) return {};
    const out = {};
    const keys = Object.keys(raw);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (DANGEROUS_KEYS.indexOf(k) === -1) {
        out[k] = raw[k];
      }
    }
    return out;
  }

  function normalizeSoundMap(partial, fallbackMap) {
    const out = {};
    for (let i = 0; i < SOUND_CHANNEL_IDS.length; i += 1) {
      const id = SOUND_CHANNEL_IDS[i];
      const base = fallbackMap && hasOwn(fallbackMap, id) ? fallbackMap[id] : 0;
      const raw = partial && hasOwn(partial, id) ? partial[id] : base;
      out[id] = clampNumber(raw, 0, 100, 0);
    }
    return out;
  }

  function getWorldById(id) {
    if (typeof id !== 'string') return null;
    for (let i = 0; i < WORLDS.length; i += 1) {
      if (WORLDS[i].id === id) return WORLDS[i];
    }
    return null;
  }

  function getDefaultSoundsForWorld(worldId) {
    const world = getWorldById(worldId) || WORLDS[0];
    return normalizeSoundMap(world.defaultSounds, null);
  }

  function resolveEffectiveTimeOfDay(timeOfDay, dateObj) {
    if (timeOfDay !== 'auto') {
      return TIME_MODE_IDS.indexOf(timeOfDay) !== -1 ? timeOfDay : 'night';
    }
    const d = dateObj instanceof Date ? dateObj : new Date();
    const hour = d.getHours();
    if (hour >= 6 && hour <= 9) return 'morning';
    if (hour >= 10 && hour <= 16) return 'day';
    if (hour >= 17 && hour <= 20) return 'sunset';
    return 'night';
  }

  function normalizeFavorites(rawFavorites) {
    if (!Array.isArray(rawFavorites)) return [];
    const out = [];
    const seen = Object.create(null);
    for (let i = 0; i < rawFavorites.length; i += 1) {
      const id = typeof rawFavorites[i] === 'string' ? rawFavorites[i].trim() : '';
      if (!id || seen[id] || !getWorldById(id)) continue;
      seen[id] = true;
      out.push(id);
    }
    return out;
  }

  function normalizeSoundPresets(rawPresets) {
    if (!Array.isArray(rawPresets)) return [];
    const out = [];
    for (let i = 0; i < rawPresets.length && out.length < 12; i += 1) {
      const p = sanitizeObject(rawPresets[i]);
      const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 40) : ('preset-' + i);
      const name = typeof p.name === 'string' ? p.name.trim().slice(0, 48) : '';
      if (!name) continue;
      out.push({
        id: id,
        name: name,
        sounds: normalizeSoundMap(p.sounds, null)
      });
    }
    return out;
  }

  function createDefaultState() {
    return {
      worldId: DEFAULT_STATE.worldId,
      timeOfDay: DEFAULT_STATE.timeOfDay,
      season: DEFAULT_STATE.season,
      weatherOverride: DEFAULT_STATE.weatherOverride,
      eveningRitual: DEFAULT_STATE.eveningRitual,
      favorites: [],
      sequencerPool: DEFAULT_STATE.sequencerPool,
      focusMode: DEFAULT_STATE.focusMode,
      focusEndsAt: DEFAULT_STATE.focusEndsAt,
      focusPhase: DEFAULT_STATE.focusPhase,
      lockSoundMix: DEFAULT_STATE.lockSoundMix,
      soundPresets: [],
      clockMode: DEFAULT_STATE.clockMode,
      clock24h: DEFAULT_STATE.clock24h,
      brightness: DEFAULT_STATE.brightness,
      oledOrbit: DEFAULT_STATE.oledOrbit,
      sleepTimerMinutes: DEFAULT_STATE.sleepTimerMinutes,
      sleepEndsAt: DEFAULT_STATE.sleepEndsAt,
      sequencerMinutes: DEFAULT_STATE.sequencerMinutes,
      masterVolume: DEFAULT_STATE.masterVolume,
      muted: DEFAULT_STATE.muted,
      sounds: normalizeSoundMap(DEFAULT_STATE.sounds, null),
      lang: DEFAULT_STATE.lang,
      region: DEFAULT_STATE.region,
      isPro: false,
      planId: 'free',
      demoWorldId: null,
      demoEndsAt: null,
      updatedAt: 0
    };
  }

  function cloneState(state) {
    const base = createDefaultState();
    const src = isPlainObject(state) ? state : base;
    return {
      worldId: getWorldById(src.worldId) ? src.worldId : base.worldId,
      timeOfDay: TIME_MODE_IDS.indexOf(src.timeOfDay) !== -1 ? src.timeOfDay : base.timeOfDay,
      season: SEASONS.indexOf(src.season) !== -1 ? src.season : base.season,
      weatherOverride: WEATHER_MODES.indexOf(src.weatherOverride) !== -1 ? src.weatherOverride : base.weatherOverride,
      eveningRitual: typeof src.eveningRitual === 'boolean' ? src.eveningRitual : base.eveningRitual,
      favorites: normalizeFavorites(src.favorites),
      sequencerPool: SEQUENCER_POOLS.indexOf(src.sequencerPool) !== -1 ? src.sequencerPool : base.sequencerPool,
      focusMode: FOCUS_OPTIONS.indexOf(src.focusMode) !== -1 ? src.focusMode : base.focusMode,
      focusEndsAt: typeof src.focusEndsAt === 'number' && Number.isFinite(src.focusEndsAt) ? src.focusEndsAt : null,
      focusPhase: FOCUS_PHASES.indexOf(src.focusPhase) !== -1 ? src.focusPhase : base.focusPhase,
      lockSoundMix: typeof src.lockSoundMix === 'boolean' ? src.lockSoundMix : base.lockSoundMix,
      soundPresets: normalizeSoundPresets(src.soundPresets),
      clockMode: CLOCK_MODES.indexOf(src.clockMode) !== -1 ? src.clockMode : base.clockMode,
      clock24h: typeof src.clock24h === 'boolean' ? src.clock24h : base.clock24h,
      brightness: clampNumber(src.brightness, 20, 100, base.brightness),
      oledOrbit: typeof src.oledOrbit === 'boolean' ? src.oledOrbit : base.oledOrbit,
      sleepTimerMinutes: SLEEP_OPTIONS.indexOf(src.sleepTimerMinutes) !== -1 ? src.sleepTimerMinutes : base.sleepTimerMinutes,
      sleepEndsAt: typeof src.sleepEndsAt === 'number' && Number.isFinite(src.sleepEndsAt) ? src.sleepEndsAt : null,
      sequencerMinutes: SEQUENCER_OPTIONS.indexOf(src.sequencerMinutes) !== -1 ? src.sequencerMinutes : base.sequencerMinutes,
      masterVolume: clampNumber(src.masterVolume, 0, 100, base.masterVolume),
      muted: typeof src.muted === 'boolean' ? src.muted : base.muted,
      sounds: normalizeSoundMap(src.sounds, base.sounds),
      lang: SUPPORTED_LANGS.indexOf(src.lang) !== -1 ? src.lang : base.lang,
      region: hasOwn(PRICING_REGIONS, src.region) ? src.region : base.region,
      isPro: Boolean(src.isPro),
      planId: typeof src.planId === 'string' ? src.planId : base.planId,
      demoWorldId: src.demoWorldId && getWorldById(src.demoWorldId) ? src.demoWorldId : null,
      demoEndsAt: typeof src.demoEndsAt === 'number' && Number.isFinite(src.demoEndsAt) ? src.demoEndsAt : null,
      updatedAt: typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? src.updatedAt : 0
    };
  }

  function applyStatePatch(currentState, rawPatch, options) {
    const opts = isPlainObject(options) ? options : {};
    const now = typeof opts.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now();
    const safeCurrent = cloneState(currentState);
    const patch = sanitizeObject(rawPatch);

    if (hasOwn(patch, 'isPro') || hasOwn(patch, 'planId')) {
      return {
        ok: false,
        status: 403,
        error: 'BILLING_ENDPOINT_REQUIRED',
        state: safeCurrent
      };
    }

    const nextState = cloneState(safeCurrent);
    let soundsUpdated = false;

    // Auto-clear expired demo
    if (nextState.demoEndsAt && now >= nextState.demoEndsAt) {
      nextState.demoWorldId = null;
      nextState.demoEndsAt = null;
      nextState.sounds = getDefaultSoundsForWorld(nextState.worldId);
    }

    // Explicit stopDemo
    if (patch.stopDemo === true) {
      nextState.demoWorldId = null;
      nextState.demoEndsAt = null;
      nextState.sounds = getDefaultSoundsForWorld(nextState.worldId);
      soundsUpdated = true;
    }

    // Explicit startDemoWorldId (15s live preview)
    if (hasOwn(patch, 'startDemoWorldId')) {
      const demoWorld = getWorldById(patch.startDemoWorldId);
      if (!demoWorld) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_WORLD',
          state: safeCurrent
        };
      }
      nextState.demoWorldId = demoWorld.id;
      nextState.demoEndsAt = now + 15000;
      nextState.sounds = getDefaultSoundsForWorld(demoWorld.id);
      soundsUpdated = true;
    }

    // Validate and apply worldId
    let worldChanged = false;
    if (hasOwn(patch, 'worldId')) {
      const targetWorld = getWorldById(patch.worldId);
      if (!targetWorld) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_WORLD',
          state: safeCurrent
        };
      }
      if (!safeCurrent.isPro && !targetWorld.free) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'world',
          targetWorldId: patch.worldId,
          state: safeCurrent
        };
      }
      nextState.worldId = targetWorld.id;
      worldChanged = true;
      if (!safeCurrent.isPro && !hasOwn(patch, 'startDemoWorldId')) {
        nextState.demoWorldId = null;
        nextState.demoEndsAt = null;
        nextState.sounds = getDefaultSoundsForWorld(targetWorld.id);
        soundsUpdated = true;
      }
    }

    // Validate and apply timeOfDay
    if (hasOwn(patch, 'timeOfDay')) {
      if (TIME_MODE_IDS.indexOf(patch.timeOfDay) === -1) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_TIME_MODE',
          state: safeCurrent
        };
      }
      if (!safeCurrent.isPro && patch.timeOfDay === 'auto') {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'autoTime',
          state: safeCurrent
        };
      }
      nextState.timeOfDay = patch.timeOfDay;
    }

    // Validate and apply sequencerMinutes
    if (hasOwn(patch, 'sequencerMinutes')) {
      const seqVal = Number(patch.sequencerMinutes);
      if (SEQUENCER_OPTIONS.indexOf(seqVal) === -1) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_SEQUENCER',
          state: safeCurrent
        };
      }
      if (!safeCurrent.isPro && seqVal > 0) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'sequencer',
          state: safeCurrent
        };
      }
      nextState.sequencerMinutes = seqVal;
    }

    // Validate and apply custom sounds
    if (hasOwn(patch, 'sounds')) {
      if (!safeCurrent.isPro) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'mixer',
          state: safeCurrent
        };
      }
      if (!isPlainObject(patch.sounds)) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_SOUNDS',
          state: safeCurrent
        };
      }
      const cleanSounds = sanitizeObject(patch.sounds);
      nextState.sounds = normalizeSoundMap(cleanSounds, nextState.sounds);
      soundsUpdated = true;
    }

    // Apply lockSoundMix before evaluating world switch behavior
    if (hasOwn(patch, 'lockSoundMix') && typeof patch.lockSoundMix === 'boolean') {
      nextState.lockSoundMix = patch.lockSoundMix;
    }

    // If Pro switched worlds without passing explicit sounds or starting a demo,
    // keep current mix when lockSoundMix is enabled; otherwise load world defaults.
    if (safeCurrent.isPro && worldChanged && !soundsUpdated && !nextState.lockSoundMix) {
      nextState.sounds = getDefaultSoundsForWorld(nextState.worldId);
    }

    // Season & Focus mode
    if (hasOwn(patch, 'season') && SEASONS.indexOf(patch.season) !== -1) {
      nextState.season = patch.season;
    }

    const isDemoActive = Boolean(nextState.demoWorldId && nextState.demoEndsAt && now < nextState.demoEndsAt);

    // Weather override (Pro-gated when !== 'auto', unless demo active)
    if (hasOwn(patch, 'weatherOverride')) {
      if (WEATHER_MODES.indexOf(patch.weatherOverride) === -1) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_WEATHER_MODE',
          state: safeCurrent
        };
      }
      if (!safeCurrent.isPro && !isDemoActive && patch.weatherOverride !== 'auto') {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'weatherOverride',
          state: safeCurrent
        };
      }
      nextState.weatherOverride = patch.weatherOverride;
    }

    // Evening ritual (boolean)
    if (hasOwn(patch, 'eveningRitual') && typeof patch.eveningRitual === 'boolean') {
      nextState.eveningRitual = patch.eveningRitual;
    }

    // Favorites (available in both Free and Pro)
    if (hasOwn(patch, 'favorites')) {
      nextState.favorites = normalizeFavorites(patch.favorites);
    }

    // Sequencer pool
    if (hasOwn(patch, 'sequencerPool') && SEQUENCER_POOLS.indexOf(patch.sequencerPool) !== -1) {
      nextState.sequencerPool = patch.sequencerPool;
    }

    // Sound mixer preset CRUD (Pro-gated)
    if (hasOwn(patch, 'saveSoundPreset')) {
      if (!safeCurrent.isPro) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'soundPresets',
          state: safeCurrent
        };
      }
      const spInput = sanitizeObject(patch.saveSoundPreset);
      const spName = typeof spInput.name === 'string' ? spInput.name.trim().slice(0, 48) : '';
      if (!spName) {
        return {
          ok: false,
          status: 400,
          error: 'INVALID_SOUND_PRESET',
          state: safeCurrent
        };
      }
      const list = normalizeSoundPresets(nextState.soundPresets);
      const requestedId = typeof spInput.id === 'string' && spInput.id.trim() ? spInput.id.trim().slice(0, 40) : '';
      let existingIdx = -1;
      for (let i = 0; i < list.length; i += 1) {
        if ((requestedId && list[i].id === requestedId) || list[i].name.toLowerCase() === spName.toLowerCase()) {
          existingIdx = i;
          break;
        }
      }
      const presetSounds = normalizeSoundMap(nextState.sounds, null);
      if (existingIdx !== -1) {
        list[existingIdx] = {
          id: list[existingIdx].id,
          name: spName,
          sounds: presetSounds
        };
      } else {
        const newId = requestedId || ('sp_' + now.toString(36) + '_' + Math.floor(Math.random() * 1000));
        list.push({
          id: newId,
          name: spName,
          sounds: presetSounds
        });
        if (list.length > 12) {
          list.splice(0, list.length - 12);
        }
      }
      nextState.soundPresets = list;
    }

    if (hasOwn(patch, 'applySoundPresetId')) {
      if (!safeCurrent.isPro) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'soundPresets',
          state: safeCurrent
        };
      }
      const targetId = typeof patch.applySoundPresetId === 'string' ? patch.applySoundPresetId.trim() : '';
      const list = normalizeSoundPresets(nextState.soundPresets);
      let foundPreset = null;
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].id === targetId) {
          foundPreset = list[i];
          break;
        }
      }
      if (!foundPreset) {
        return {
          ok: false,
          status: 404,
          error: 'SOUND_PRESET_NOT_FOUND',
          state: safeCurrent
        };
      }
      nextState.sounds = normalizeSoundMap(foundPreset.sounds, null);
      soundsUpdated = true;
    }

    if (hasOwn(patch, 'deleteSoundPresetId')) {
      if (!safeCurrent.isPro) {
        return {
          ok: false,
          status: 403,
          error: 'PRO_REQUIRED',
          gatedFeature: 'soundPresets',
          state: safeCurrent
        };
      }
      const delId = typeof patch.deleteSoundPresetId === 'string' ? patch.deleteSoundPresetId.trim() : '';
      nextState.soundPresets = normalizeSoundPresets(nextState.soundPresets).filter(function (p) {
        return p.id !== delId;
      });
    }
    if (hasOwn(patch, 'focusMode') && FOCUS_OPTIONS.indexOf(patch.focusMode) !== -1) {
      nextState.focusMode = patch.focusMode;
      if (patch.focusMode === 'off') {
        nextState.focusEndsAt = null;
        nextState.focusPhase = 'work';
      } else if (!hasOwn(patch, 'focusEndsAt')) {
        const workMin = patch.focusMode === '50_10' ? 50 : 25;
        nextState.focusPhase = 'work';
        nextState.focusEndsAt = now + workMin * 60000;
      }
    }
    if (hasOwn(patch, 'focusPhase') && FOCUS_PHASES.indexOf(patch.focusPhase) !== -1) {
      nextState.focusPhase = patch.focusPhase;
    }
    if (hasOwn(patch, 'focusEndsAt')) {
      nextState.focusEndsAt = (typeof patch.focusEndsAt === 'number' && Number.isFinite(patch.focusEndsAt))
        ? patch.focusEndsAt
        : null;
    }
    if (hasOwn(patch, 'soundPresets')) {
      nextState.soundPresets = normalizeSoundPresets(patch.soundPresets);
    }

    // Numeric clamps
    if (hasOwn(patch, 'brightness')) {
      nextState.brightness = clampNumber(patch.brightness, 20, 100, safeCurrent.brightness);
    }
    if (hasOwn(patch, 'masterVolume')) {
      nextState.masterVolume = clampNumber(patch.masterVolume, 0, 100, safeCurrent.masterVolume);
    }

    // Booleans
    if (hasOwn(patch, 'oledOrbit') && typeof patch.oledOrbit === 'boolean') {
      nextState.oledOrbit = patch.oledOrbit;
    }
    if (hasOwn(patch, 'muted') && typeof patch.muted === 'boolean') {
      nextState.muted = patch.muted;
    }
    if (hasOwn(patch, 'clock24h') && typeof patch.clock24h === 'boolean') {
      nextState.clock24h = patch.clock24h;
    }

    // Enums
    if (hasOwn(patch, 'lang') && SUPPORTED_LANGS.indexOf(patch.lang) !== -1) {
      nextState.lang = patch.lang;
    }
    if (hasOwn(patch, 'clockMode') && CLOCK_MODES.indexOf(patch.clockMode) !== -1) {
      nextState.clockMode = patch.clockMode;
    }
    if (hasOwn(patch, 'region') && hasOwn(PRICING_REGIONS, patch.region)) {
      nextState.region = patch.region;
    }
    if (hasOwn(patch, 'sleepTimerMinutes')) {
      const sleepVal = Number(patch.sleepTimerMinutes);
      if (SLEEP_OPTIONS.indexOf(sleepVal) !== -1) {
        nextState.sleepTimerMinutes = sleepVal;
        nextState.sleepEndsAt = sleepVal > 0 ? now + sleepVal * 60000 : null;
      }
    }

    nextState.updatedAt = now;
    return {
      ok: true,
      status: 200,
      state: nextState
    };
  }

  function computeFocusTick(state, now) {
    const src = isPlainObject(state) ? state : {};
    const mode = FOCUS_OPTIONS.indexOf(src.focusMode) !== -1 ? src.focusMode : 'off';
    const currentPhase = FOCUS_PHASES.indexOf(src.focusPhase) !== -1 ? src.focusPhase : 'work';
    const currentEndsAt = typeof src.focusEndsAt === 'number' && Number.isFinite(src.focusEndsAt)
      ? src.focusEndsAt
      : null;
    const nowTs = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();

    if (mode === 'off' || currentEndsAt === null || nowTs < currentEndsAt) {
      return {
        transitioned: false,
        focusPhase: currentPhase,
        focusEndsAt: currentEndsAt
      };
    }

    const nextPhase = currentPhase === 'work' ? 'break' : 'work';
    const workMin = mode === '50_10' ? 50 : 25;
    const breakMin = mode === '50_10' ? 10 : 5;
    const durationMin = nextPhase === 'work' ? workMin : breakMin;
    return {
      transitioned: true,
      focusPhase: nextPhase,
      focusEndsAt: nowTs + durationMin * 60000
    };
  }

  return {
    APP_META: APP_META,
    SOUND_CHANNELS: SOUND_CHANNELS,
    TIME_MODES: TIME_MODES,
    SEASONS: SEASONS,
    WEATHER_MODES: WEATHER_MODES,
    FOCUS_OPTIONS: FOCUS_OPTIONS,
    SLEEP_OPTIONS: SLEEP_OPTIONS,
    SEQUENCER_OPTIONS: SEQUENCER_OPTIONS,
    SEQUENCER_POOLS: SEQUENCER_POOLS,
    SKU_IDS: SKU_IDS,
    PRICING_REGIONS: PRICING_REGIONS,
    WORLDS: WORLDS,
    FEATURED_WORLD_IDS: FEATURED_WORLD_IDS,
    QUICK_SCENE_IDS: QUICK_SCENE_IDS,
    DEFAULT_STATE: DEFAULT_STATE,
    getWorldById: getWorldById,
    getDefaultSoundsForWorld: getDefaultSoundsForWorld,
    resolveEffectiveTimeOfDay: resolveEffectiveTimeOfDay,
    createDefaultState: createDefaultState,
    cloneState: cloneState,
    applyStatePatch: applyStatePatch,
    computeFocusTick: computeFocusTick
  };
});
