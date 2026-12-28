/**
 * Cozy Voxel Worlds TV — Localization Dictionary (RU / EN)
 * Zero external dependencies, zero ads, zero third-party trademarks.
 */
(function (root) {
  'use strict';

  var DICTS = {
    ru: {
      appName: 'Cozy Voxel Worlds TV',
      brandSubtitle: 'Уютные воксельные миры',
      badgeFree: 'FREE',
      badgePro: 'PRO',
      badgeDemo: 'ДЕМО',

      // Top bar
      btnQrRemote: 'QR Пульт',
      btnMenu: 'Меню и коллекция',
      btnFullscreen: 'Полный экран',
      btnClose: 'Закрыть',
      btnBack: 'Назад',
      btnCancel: 'Отмена',
      statusMuted: 'Без звука',
      statusSoundOn: 'Звук',
      statusSleepShort: 'Сон {min} мин',
      statusSleepClock: 'Сон {time}',
      statusDemoShort: 'Демо {sec}с',

      // Main menu
      quickScenesLabel: 'Быстрые сцены',
      allWorldsBtn: 'Все 14 миров →',
      worldFreeTag: 'FREE',
      worldProTag: 'PRO',
      worldActiveTag: 'АКТИВНО',
      remoteHint: '▲▼◀▶ Навигация  •  OK Выбрать  •  Назад Скрыть/Выход',
      remoteHintHidden: 'Нажмите OK или ▲▼◀▶, чтобы открыть меню',

      // Drawer tabs
      drawerTitle: 'Коллекция и настройки',
      tabCollection: 'Коллекция (14)',
      tabMixer: 'Микшер звуков',
      tabSettings: 'Настройки ТВ',
      sequencerLabel: 'Авто-смена миров',
      sequencerOff: 'Выкл',
      sequencerMin: '{n} мин',
      sequencerHint: 'Плавно чередует все 14 миров по кругу.',

      // Mixer
      mixerMaster: 'Общая громкость',
      mixerMute: 'Выключить звук',
      mixerUnmute: 'Включить звук',
      mixerLockTitle: 'Студийный микшер звуков — PRO',
      mixerLockDesc: 'Комбинируйте 6 синтезированных природных каналов: костёр, дождь, ветер, ручей, волны и мягкий белый шум.',
      mixerDemoBtn: '▶ 15-сек живое демо',
      mixerUnlockBtn: 'Открыть Pro',
      mixerHint: '◀▶ Регулировка громкости  •  OK Вкл/Выкл звук',

      sound_fire: 'Костёр',
      sound_rain: 'Дождь',
      sound_wind: 'Ветер',
      sound_stream: 'Ручей',
      sound_waves: 'Волны',
      sound_whitenoise: 'Белый шум',

      // Settings
      settingSleep: 'Таймер сна',
      settingSleepOff: 'Выкл',
      settingSleepMin: '{n} мин',
      settingSleepHint: 'Плавное затухание звука и чёрный экран для защиты OLED.',
      settingTime: 'Время суток',
      time_morning: 'Утро',
      time_day: 'День',
      time_sunset: 'Закат',
      time_night: 'Ночь',
      time_auto: 'Авто (часы)',
      settingClock: 'Виджет часов',
      clock_off: 'Выкл',
      clock_minimal: 'Мини',
      clock_card: 'Карточка',
      settingClockFormat: 'Формат времени',
      clock24hOn: '24 часа',
      clock24hOff: '12 часов',
      settingBrightness: 'Ночник (яркость)',
      settingOledOrbit: 'Сдвиг OLED',
      toggleOn: 'Вкл',
      toggleOff: 'Выкл',
      settingLanguage: 'Язык интерфейса',
      settingRegion: 'Регион цен',
      region_cis: 'СНГ ($4.99)',
      region_us: 'США ($5.99)',
      region_eu: 'Европа (€5.99)',
      region_plus: 'Tier-1+ ($6.99)',
      settingProCardTitle: 'Cozy Voxel Pro',
      settingProCardActive: 'Активен тариф: {plan}. Все 14 миров и функции разблокированы.',
      settingProCardFree: 'Откройте все 14 миров, 6-канальный микшер, авто-время и ротацию сцен.',
      btnManagePro: 'Открыть Pro / Восстановить',
      btnRestore: 'Восстановить покупки',

      // Demo banner
      demoBannerTitle: 'Живое демо PRO • {sec}с',
      demoBannerUnlock: 'Открыть Pro',
      demoBannerClose: 'Закрыть',
      demoEndedToast: 'Демо завершено. Откройте Pro для полного доступа к 14 мирам.',

      // Pro modal
      proTitle: 'Cozy Voxel Worlds Pro',
      proSubtitle: 'Спокойные воксельные миры без рекламы и подписок-ловушек.',
      proCompareFeature: 'Возможность',
      proCompareFree: 'Free',
      proComparePro: 'Pro',
      proRowWorlds: 'Воксельные миры',
      proRowWorldsFree: '3 мира',
      proRowWorldsPro: 'Все 14 миров',
      proRowMixer: 'Микшер 6 звуков',
      proRowMixerFree: 'Авто-пресеты',
      proRowMixerPro: 'Полный контроль',
      proRowTime: 'Время суток',
      proRowTimeFree: 'Вручную',
      proRowTimePro: 'Авто по часам',
      proRowSeq: 'Авто-смена миров',
      proRowSeqFree: '—',
      proRowSeqPro: '3 / 5 / 10 / 15 мин',
      proRowAds: 'Реклама и трекинг',
      proRowAdsFree: 'Нет',
      proRowAdsPro: 'Нет',
      proLiveDemoBtn: '▶ 15-сек живое демо',
      proPlanMonthly: 'Месяц',
      proPlanYearly: 'Год',
      proPlanLifetime: 'Навсегда',
      proPerMonth: '/мес',
      proPerYear: '/год',
      proOneTime: 'один раз',
      proBadgeBest: 'Выгодно',
      proBadgeFavorite: 'Хит ТВ',
      proPrivacyLink: 'Конфиденциальность',
      proTermsLink: 'Условия использования',
      proRestoreSuccess: 'Покупки Pro успешно восстановлены.',
      proRestoreEmpty: 'Активные покупки Pro не найдены.',
      proUnlockSuccess: 'Добро пожаловать в Cozy Voxel Pro! Все 14 миров открыты.',
      proUnlockError: 'Не удалось завершить активацию. Попробуйте снова.',

      // Parental gate
      parentalTitle: 'Проверка для взрослых',
      parentalDesc: 'Решите простой пример, чтобы перейти к подтверждению покупки Pro.',
      parentalError: 'Неверный ответ. Попробуйте новый пример.',
      parentalCancel: 'Отмена',

      // QR modal
      qrTitle: 'Управление со смартфона',
      qrSubtitle: 'Удобный веб-пульт без установки приложений — работает в вашей Wi-Fi сети.',
      qrStep1: '1. Подключите смартфон к той же сети Wi-Fi, что и телевизор.',
      qrStep2: '2. Наведите камеру телефона на QR-код или откройте адрес ниже.',
      qrStep3: '3. Мгновенно переключайте миры, микшер звуков и таймер сна.',
      qrOfflineNote: 'Автономный режим ТВ: локальный Wi-Fi сервер недоступен. Используйте пульт телевизора или запустите приложение через локальный сервер.',
      qrStandaloneTitle: 'Автономный ТВ-режим',
      qrStandaloneDesc: 'Локальный Wi-Fi сервер не обнаружен. Пульт со смартфона по QR доступен на Android TV / Apple TV или при запуске локального сервера.',
      qrWifiTips: '1. Отключите 4G/5G и VPN · 2. Не гостевой Wi-Fi (AP Isolation) · 3. Одна сеть с ТВ',
      lockSoundMixLabel: 'Фиксировать микс звуков',
      lockSoundMixSub: 'Сохранять громкость каналов при смене миров',
      focusModeLabel: 'Фокус / Помодоро',
      focusOff: 'Выкл',
      focus25_5: '25:5',
      focus50_10: '50:10',
      focusPhaseWork: 'Фокус',
      focusPhaseBreak: 'Перерыв',
      eveningRitualLabel: 'Вечерний ритуал',
      eveningRitualDesc: 'Плавное приглушение звука и света за 10 мин до сна',
      settingSeason: 'Сезон',
      season_auto: 'Авто',
      season_spring: 'Весна',
      season_summer: 'Лето',
      season_autumn: 'Осень',
      season_winter: 'Зима',
      settingWeather: 'Погода',
      weather_auto: 'Авто',
      weather_clear: 'Ясно',
      weather_rain: 'Дождь',
      weather_snow: 'Снег',
      weather_fog: 'Туман',
      seqPoolLabel: 'Пул ротации',
      seqPoolAll: 'Все',
      seqPoolFavorites: 'Избранное',
      favAdd: 'В избранное',
      favRemove: 'Убрать из избранного',
      qrUrlLabel: 'Адрес пульта:',
      qrLocalOnly: 'http://localhost:3838/remote.html',

      // Clock / Toasts
      clockPeriodAm: 'AM',
      clockPeriodPm: 'PM',
      toastFullscreenError: 'Полноэкранный режим недоступен в этом браузере.',
      toastSaved: 'Настройки сохранены',
      toastSleepSet: 'Таймер сна: {min} мин',
      toastSleepOff: 'Таймер сна выключен',
      toastSleepDone: 'Таймер сна завершён. Нажмите OK, чтобы проснуться.',
      toastAudioOn: 'Звук включён',
      toastAudioOff: 'Звук выключен',
      toastSeqSet: 'Авто-смена миров: каждые {min} мин',
      toastSeqOff: 'Авто-смена миров выключена',
      toastExitHint: 'Нажмите «Назад» ещё раз для выхода',
      langLabel: 'RU'
    },

    en: {
      appName: 'Cozy Voxel Worlds TV',
      brandSubtitle: 'Peaceful voxel ambient sanctuary',
      badgeFree: 'FREE',
      badgePro: 'PRO',
      badgeDemo: 'DEMO',

      // Top bar
      btnQrRemote: 'QR Remote',
      btnMenu: 'More ☰',
      btnFullscreen: 'Fullscreen',
      btnClose: 'Close',
      btnBack: 'Back',
      btnCancel: 'Cancel',
      statusMuted: 'Muted',
      statusSoundOn: 'Audio',
      statusSleepShort: 'Sleep {min}m',
      statusSleepClock: 'Sleep {time}',
      statusDemoShort: 'Demo {sec}s',

      // Main menu
      quickScenesLabel: 'Quick Scenes',
      allWorldsBtn: 'All 14 Worlds →',
      worldFreeTag: 'FREE',
      worldProTag: 'PRO',
      worldActiveTag: 'ACTIVE',
      remoteHint: '▲▼◀▶ Navigate  •  OK Select  •  Back Hide/Exit',
      remoteHintHidden: 'Press OK or ▲▼◀▶ to open controls',

      // Drawer tabs
      drawerTitle: 'Collection & Settings',
      tabCollection: 'Collection (14)',
      tabMixer: 'Sound Mixer',
      tabSettings: 'TV Settings',
      sequencerLabel: 'World Sequencer',
      sequencerOff: 'Off',
      sequencerMin: '{n} min',
      sequencerHint: 'Smoothly cycles through all 14 worlds automatically.',

      // Mixer
      mixerMaster: 'Master Volume',
      mixerMute: 'Mute Audio',
      mixerUnmute: 'Unmute Audio',
      mixerLockTitle: 'Studio Sound Mixer — PRO',
      mixerLockDesc: 'Blend 6 procedurally synthesized ambient channels: campfire, rain, wind, stream, ocean waves, and soft white noise.',
      mixerDemoBtn: '▶ 15s Live Demo',
      mixerUnlockBtn: 'Unlock Pro',
      mixerHint: '◀▶ Adjust Volume  •  OK Mute/Unmute',

      sound_fire: 'Campfire',
      sound_rain: 'Rain',
      sound_wind: 'Wind',
      sound_stream: 'Stream',
      sound_waves: 'Waves',
      sound_whitenoise: 'White Noise',

      // Settings
      settingSleep: 'Sleep Timer',
      settingSleepOff: 'Off',
      settingSleepMin: '{n} min',
      settingSleepHint: 'Gradual audio fade-out followed by a pure black OLED curtain.',
      settingTime: 'Time of Day',
      time_morning: 'Morning',
      time_day: 'Day',
      time_sunset: 'Sunset',
      time_night: 'Night',
      time_auto: 'Auto by Clock',
      settingClock: 'Clock Widget',
      clock_off: 'Off',
      clock_minimal: 'Minimal',
      clock_card: 'Card',
      settingClockFormat: 'Clock Format',
      clock24hOn: '24-hour',
      clock24hOff: '12-hour',
      settingBrightness: 'Nightlight Brightness',
      settingOledOrbit: 'OLED Pixel Orbit',
      toggleOn: 'On',
      toggleOff: 'Off',
      settingLanguage: 'Language',
      settingRegion: 'Pricing Region',
      region_cis: 'CIS ($4.99)',
      region_us: 'US ($5.99)',
      region_eu: 'Europe (€5.99)',
      region_plus: 'Tier-1+ ($6.99)',
      settingProCardTitle: 'Cozy Voxel Pro',
      settingProCardActive: 'Active plan: {plan}. All 14 worlds and features are unlocked.',
      settingProCardFree: 'Unlock all 14 worlds, 6-channel mixer, auto time-of-day, and world sequencer.',
      btnManagePro: 'Unlock Pro / Restore',
      btnRestore: 'Restore Purchases',

      // Demo banner
      demoBannerTitle: 'Live PRO Demo • {sec}s',
      demoBannerUnlock: 'Unlock Pro',
      demoBannerClose: 'Close',
      demoEndedToast: 'Live demo ended. Unlock Pro for full access to all 14 worlds.',

      // Pro modal
      proTitle: 'Cozy Voxel Worlds Pro',
      proSubtitle: 'Calm voxel living-room art with zero ads and zero tracking.',
      proCompareFeature: 'Feature',
      proCompareFree: 'Free',
      proComparePro: 'Pro',
      proRowWorlds: 'Voxel Worlds',
      proRowWorldsFree: '3 worlds',
      proRowWorldsPro: 'All 14 worlds',
      proRowMixer: '6-Channel Mixer',
      proRowMixerFree: 'Auto presets',
      proRowMixerPro: 'Full control',
      proRowTime: 'Time of Day',
      proRowTimeFree: 'Manual',
      proRowTimePro: 'Auto by clock',
      proRowSeq: 'World Sequencer',
      proRowSeqFree: '—',
      proRowSeqPro: '3 / 5 / 10 / 15 min',
      proRowAds: 'Ads & Tracking',
      proRowAdsFree: 'None',
      proRowAdsPro: 'None',
      proLiveDemoBtn: '▶ 15s Live Demo',
      proPlanMonthly: 'Monthly',
      proPlanYearly: 'Yearly',
      proPlanLifetime: 'Lifetime',
      proPerMonth: '/mo',
      proPerYear: '/yr',
      proOneTime: 'one-time',
      proBadgeBest: 'Best Value',
      proBadgeFavorite: 'TV Favorite',
      proPrivacyLink: 'Privacy Policy',
      proTermsLink: 'Terms of Use',
      proRestoreSuccess: 'Pro purchases restored successfully.',
      proRestoreEmpty: 'No active Pro purchases found.',
      proUnlockSuccess: 'Welcome to Cozy Voxel Pro! All 14 worlds are now unlocked.',
      proUnlockError: 'Could not complete unlock. Please try again.',

      // Parental gate
      parentalTitle: 'Parental Verification',
      parentalDesc: 'Please solve this quick sum before confirming a Pro purchase.',
      parentalError: 'Incorrect answer. Please try the new question.',
      parentalCancel: 'Cancel',

      // QR modal
      qrTitle: 'Phone Web Remote',
      qrSubtitle: 'No app install needed — works directly over your local Wi-Fi.',
      qrStep1: '1. Connect your phone to the same Wi-Fi network as this TV.',
      qrStep2: '2. Scan the QR code with your camera or open the link below.',
      qrStep3: '3. Switch worlds, blend ambient sound, and set sleep timers.',
      qrOfflineNote: 'Standalone TV mode: local Wi-Fi server is offline. Use your TV remote or launch via the local server.',
      qrStandaloneTitle: 'Standalone TV Mode',
      qrStandaloneDesc: 'No local Wi-Fi server detected. Smartphone QR remote is available on Android TV / Apple TV or with the local LAN server.',
      qrWifiTips: '1. Disable 4G/5G & VPN · 2. Avoid guest Wi-Fi (AP Isolation) · 3. Same network as TV',
      lockSoundMixLabel: 'Lock Sound Mix',
      lockSoundMixSub: 'Keep sound levels unchanged when switching worlds',
      focusModeLabel: 'Pomodoro / Focus',
      focusOff: 'Off',
      focus25_5: '25:5',
      focus50_10: '50:10',
      focusPhaseWork: 'Focus',
      focusPhaseBreak: 'Break',
      eveningRitualLabel: 'Evening Ritual',
      eveningRitualDesc: 'Smoothly fade audio and brightness in the last 10 min before sleep',
      settingSeason: 'Season',
      season_auto: 'Auto',
      season_spring: 'Spring',
      season_summer: 'Summer',
      season_autumn: 'Autumn',
      season_winter: 'Winter',
      settingWeather: 'Weather',
      weather_auto: 'Auto',
      weather_clear: 'Clear',
      weather_rain: 'Rain',
      weather_snow: 'Snow',
      weather_fog: 'Fog',
      seqPoolLabel: 'Sequencer Pool',
      seqPoolAll: 'All',
      seqPoolFavorites: 'Favorites',
      favAdd: 'Add to favorites',
      favRemove: 'Remove from favorites',
      qrUrlLabel: 'Remote URL:',
      qrLocalOnly: 'http://localhost:3838/remote.html',

      // Clock / Toasts
      clockPeriodAm: 'AM',
      clockPeriodPm: 'PM',
      toastFullscreenError: 'Fullscreen is not available in this browser.',
      toastSaved: 'Settings saved',
      toastSleepSet: 'Sleep timer set: {min} min',
      toastSleepOff: 'Sleep timer turned off',
      toastSleepDone: 'Sleep timer complete. Press OK to wake.',
      toastAudioOn: 'Audio resumed',
      toastAudioOff: 'Audio muted',
      toastSeqSet: 'World sequencer: every {min} min',
      toastSeqOff: 'World sequencer turned off',
      toastExitHint: 'Press Back again to exit',
      langLabel: 'EN'
    }
  };

  function normalizeLang(lang) {
    return lang === 'en' ? 'en' : 'ru';
  }

  function t(key, lang, vars) {
    var code = normalizeLang(lang);
    var dict = DICTS[code] || DICTS.ru;
    var template = dict[key];
    if (template === undefined) {
      template = DICTS.en[key] !== undefined ? DICTS.en[key] : key;
    }
    if (!vars || typeof vars !== 'object') {
      return template;
    }
    return String(template).replace(/\{(\w+)\}/g, function (match, name) {
      return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match;
    });
  }

  function getLangLabel(lang) {
    return normalizeLang(lang) === 'en' ? 'English' : 'Русский';
  }

  var api = {
    DICTS: DICTS,
    t: t,
    getLangLabel: getLangLabel
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.CozyI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
