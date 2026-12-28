(function (root, factory) {
  'use strict';
  let shared = null;
  if (typeof module === 'object' && module.exports) {
    try {
      shared = require('./shared.js');
    } catch (_err) {
      shared = null;
    }
    module.exports = factory(shared, root);
  } else {
    shared = root && root.CozyShared ? root.CozyShared : null;
    root.CozyBilling = factory(shared, root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (shared, root) {
  'use strict';

  function getShared() {
    if (shared) return shared;
    if (root && root.CozyShared) return root.CozyShared;
    return null;
  }

  function getFallbackSkuIds() {
    const s = getShared();
    return s && s.SKU_IDS ? s.SKU_IDS : {
      MONTHLY: 'cozy_pro_monthly',
      YEARLY: 'cozy_pro_yearly',
      LIFETIME: 'cozy_pro_lifetime'
    };
  }

  function getRegionalPlans(region) {
    const s = getShared();
    const key = region && s && s.PRICING_REGIONS && s.PRICING_REGIONS[region] ? region : 'cis';
    const meta = s && s.PRICING_REGIONS ? s.PRICING_REGIONS[key] : {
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
    };
    const skus = getFallbackSkuIds();
    const symbol = meta.id === 'eu' ? '€' : (meta.symbol || '$');
    const monthlyFromYearly = (Number(meta.yearlyPriceUsd) / 12).toFixed(2);
    const monthlyFromYearlyDisplay = symbol + monthlyFromYearly;

    return {
      region: meta.id,
      regionLabelRu: meta.labelRu,
      regionLabelEn: meta.labelEn,
      currency: meta.currency,
      plans: [
        {
          id: 'monthly',
          skuId: skus.MONTHLY,
          type: 'subscription',
          period: 'month',
          priceUsd: meta.monthlyPriceUsd,
          displayPrice: meta.monthlyDisplay,
          titleRu: 'Месяц',
          titleEn: 'Monthly',
          subtitleRu: 'Гибкий старт, отмена в любой момент',
          subtitleEn: 'Flexible monthly access, cancel anytime',
          badgeRu: null,
          badgeEn: null,
          highlighted: false
        },
        {
          id: 'yearly',
          skuId: skus.YEARLY,
          type: 'subscription',
          period: 'year',
          priceUsd: meta.yearlyPriceUsd,
          displayPrice: meta.yearlyDisplay,
          titleRu: 'Год',
          titleEn: 'Yearly',
          subtitleRu: 'Экономия ' + meta.yearlySavingsPercent + '% · ' + monthlyFromYearlyDisplay + '/мес',
          subtitleEn: 'Save ' + meta.yearlySavingsPercent + '% · ' + monthlyFromYearlyDisplay + '/mo',
          badgeRu: 'Выгодно',
          badgeEn: 'Best Value',
          highlighted: false
        },
        {
          id: 'lifetime',
          skuId: skus.LIFETIME,
          type: 'onetime',
          period: 'lifetime',
          priceUsd: meta.lifetimePriceUsd,
          displayPrice: meta.lifetimeDisplay,
          titleRu: 'Навсегда',
          titleEn: 'Lifetime',
          subtitleRu: 'Один платёж — все 14 миров и обновления',
          subtitleEn: 'One-time unlock — all 14 worlds & updates',
          badgeRu: 'Хит ТВ',
          badgeEn: 'TV Favorite',
          highlighted: true
        }
      ]
    };
  }

  function detectDefaultRegion() {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const lang = nav && (nav.language || (Array.isArray(nav.languages) && nav.languages[0])) || '';
    const lower = String(lang).toLowerCase();

    if (/^(ru|uk|be|kk|uz|hy|ka|az|tg|ky|mn)/.test(lower)) return 'cis';
    if (/^(en-gb|en-au|en-ca|en-nz|de-ch|fr-ch|no|nb|nn|da|sv)/.test(lower)) return 'plus';
    if (/^(de|fr|es|it|nl|pl|pt|cs|sk|ro|bg|el|fi|hu|hr|sl|et|lv|lt)/.test(lower)) return 'eu';
    if (/^(en-us|en)/.test(lower)) return 'us';
    return 'cis';
  }

  function detectPlatform() {
    const win = typeof window !== 'undefined' ? window : null;
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const ua = nav && nav.userAgent ? String(nav.userAgent).toLowerCase() : '';

    if (win && win.AndroidBilling) return 'android-tv';
    if (win && win.webkit && win.webkit.messageHandlers && win.webkit.messageHandlers.storekit) return 'tvos';
    if (ua.indexOf('tizen') !== -1 || (win && win.tizen)) return 'tizen';
    if (ua.indexOf('web0s') !== -1 || ua.indexOf('webos') !== -1 || (win && win.webOS)) return 'webos';
    if (ua.indexOf('roku') !== -1) return 'roku';
    if (ua.indexOf('android') !== -1 && (ua.indexOf('tv') !== -1 || ua.indexOf('aft') !== -1 || ua.indexOf('bravia') !== -1)) {
      return 'android-tv';
    }
    if (ua.indexOf('appletv') !== -1 || ua.indexOf('tvos') !== -1) return 'tvos';
    return 'web';
  }

  function isWorldUnlocked(state, worldId) {
    if (state && state.isPro === true) return true;
    const s = getShared();
    if (!s || typeof s.getWorldById !== 'function') return false;
    const world = s.getWorldById(worldId);
    return Boolean(world && world.free === true);
  }

  function canUseMixer(state) {
    return Boolean(state && state.isPro === true);
  }

  function canUseAutoTime(state) {
    return Boolean(state && state.isPro === true);
  }

  function canUseSequencer(state) {
    return Boolean(state && state.isPro === true);
  }

  function getActiveDemoSecondsLeft(state, now) {
    if (!state || !state.demoWorldId || typeof state.demoEndsAt !== 'number') return 0;
    const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const diff = state.demoEndsAt - ts;
    if (diff <= 0) return 0;
    return Math.ceil(diff / 1000);
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = randInt(0, i);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function createParentalChallenge() {
    const type = randInt(0, 2);
    let question = '';
    let answer = 0;

    if (type === 0) {
      const a = randInt(14, 48);
      const b = randInt(13, 39);
      question = a + ' + ' + b + ' = ?';
      answer = a + b;
    } else if (type === 1) {
      const a = randInt(4, 9);
      const b = randInt(5, 9);
      const c = randInt(3, 12);
      question = a + ' × ' + b + ' + ' + c + ' = ?';
      answer = a * b + c;
    } else {
      const a = randInt(42, 89);
      const b = randInt(14, 31);
      question = a + ' − ' + b + ' = ?';
      answer = a - b;
    }

    const optionSet = [answer];
    const offsets = [-12, -9, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 9, 12];
    let guard = 0;
    while (optionSet.length < 4 && guard < 40) {
      guard += 1;
      const offset = offsets[randInt(0, offsets.length - 1)];
      const candidate = answer + offset;
      if (candidate > 0 && optionSet.indexOf(candidate) === -1) {
        optionSet.push(candidate);
      }
    }
    while (optionSet.length < 4) {
      optionSet.push(answer + optionSet.length * 5);
    }

    const challengeId = 'pg_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    return {
      challengeId: challengeId,
      question: question,
      answer: answer,
      options: shuffleArray(optionSet)
    };
  }

  function verifyParentalAnswer(challenge, userAnswer) {
    if (!challenge || typeof challenge.answer !== 'number') return false;
    const parsed = Number(userAnswer);
    if (!Number.isFinite(parsed)) return false;
    return Math.round(parsed) === Math.round(challenge.answer);
  }

  function hasFetch() {
    return typeof fetch === 'function';
  }

  function requestParentalChallenge() {
    if (!hasFetch()) {
      return Promise.resolve(createParentalChallenge());
    }
    return fetch('/api/billing/challenge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    })
      .then(function (res) {
        if (!res.ok) throw new Error('CHALLENGE_ENDPOINT_UNAVAILABLE');
        return res.json();
      })
      .then(function (data) {
        if (data && data.challengeId && data.question && Array.isArray(data.options)) {
          return data;
        }
        return createParentalChallenge();
      })
      .catch(function () {
        return createParentalChallenge();
      });
  }

  function unlockPro(params) {
    const payload = params && typeof params === 'object' ? params : {};
    const skus = getFallbackSkuIds();
    const skuId = payload.skuId || skus.LIFETIME;
    const win = typeof window !== 'undefined' ? window : null;
    const platform = detectPlatform();

    // Native Android TV billing bridge
    if (platform === 'android-tv' && win && win.AndroidBilling && typeof win.AndroidBilling.purchase === 'function') {
      return new Promise(function (resolve) {
        try {
          const result = win.AndroidBilling.purchase(skuId);
          if (result && typeof result.then === 'function') {
            result.then(function (r) {
              resolve({ ok: true, platform: 'android-tv', skuId: skuId, result: r });
            }).catch(function (err) {
              resolve({ ok: false, platform: 'android-tv', error: String(err && err.message || err) });
            });
          } else {
            resolve({ ok: true, platform: 'android-tv', skuId: skuId, result: result });
          }
        } catch (err) {
          resolve({ ok: false, platform: 'android-tv', error: String(err && err.message || err) });
        }
      });
    }

    // Native tvOS StoreKit 2 bridge
    if (platform === 'tvos' && win && win.webkit && win.webkit.messageHandlers && win.webkit.messageHandlers.storekit) {
      try {
        win.webkit.messageHandlers.storekit.postMessage({ action: 'purchase', skuId: skuId });
        return Promise.resolve({ ok: true, platform: 'tvos', pending: true, skuId: skuId });
      } catch (err) {
        return Promise.resolve({ ok: false, platform: 'tvos', error: String(err && err.message || err) });
      }
    }

    // Local Node/LAN server endpoint (never grants Pro without verified billing)
    if (!hasFetch()) {
      return Promise.resolve({
        ok: false,
        offlineFallback: true,
        isPro: false,
        error: 'BILLING_UNAVAILABLE'
      });
    }

    return fetch('/api/billing/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        skuId: skuId,
        challengeId: payload.challengeId || null,
        answer: payload.answer !== undefined ? payload.answer : null
      })
    })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) {
            return Object.assign({ ok: false, status: res.status }, body);
          }
          return Object.assign({ ok: true, status: res.status }, body);
        });
      })
      .catch(function () {
        return {
          ok: false,
          offlineFallback: true,
          isPro: false,
          error: 'BILLING_UNAVAILABLE'
        };
      });
  }

  function restorePurchases() {
    const win = typeof window !== 'undefined' ? window : null;
    const platform = detectPlatform();

    if (platform === 'android-tv' && win && win.AndroidBilling && typeof win.AndroidBilling.restore === 'function') {
      try {
        const res = win.AndroidBilling.restore();
        return Promise.resolve({ ok: true, platform: 'android-tv', result: res });
      } catch (err) {
        return Promise.resolve({ ok: false, platform: 'android-tv', error: String(err && err.message || err) });
      }
    }

    if (platform === 'tvos' && win && win.webkit && win.webkit.messageHandlers && win.webkit.messageHandlers.storekit) {
      try {
        win.webkit.messageHandlers.storekit.postMessage({ action: 'restore' });
        return Promise.resolve({ ok: true, platform: 'tvos', pending: true });
      } catch (err) {
        return Promise.resolve({ ok: false, platform: 'tvos', error: String(err && err.message || err) });
      }
    }

    if (!hasFetch()) {
      return Promise.resolve({ ok: false, restored: false, error: 'SERVER_UNAVAILABLE' });
    }

    return fetch('/api/billing/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) {
            return Object.assign({ ok: false, status: res.status }, body);
          }
          return Object.assign({ ok: true, status: res.status }, body);
        });
      })
      .catch(function () {
        return { ok: false, restored: false, error: 'SERVER_UNAVAILABLE' };
      });
  }

  return {
    getRegionalPlans: getRegionalPlans,
    detectDefaultRegion: detectDefaultRegion,
    detectPlatform: detectPlatform,
    isWorldUnlocked: isWorldUnlocked,
    canUseMixer: canUseMixer,
    canUseAutoTime: canUseAutoTime,
    canUseSequencer: canUseSequencer,
    getActiveDemoSecondsLeft: getActiveDemoSecondsLeft,
    createParentalChallenge: createParentalChallenge,
    verifyParentalAnswer: verifyParentalAnswer,
    requestParentalChallenge: requestParentalChallenge,
    unlockPro: unlockPro,
    restorePurchases: restorePurchases
  };
});
