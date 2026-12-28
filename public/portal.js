/**
 * Cozy Voxel Worlds TV — Portal Client Script (about.html & install.html)
 * Strictly CSP-safe: zero inline scripts, zero inline event attributes.
 * Handles EN/RU language toggle and copy-to-clipboard buttons.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'cozy_portal_lang';
  var SUPPORTED = { en: true, ru: true };

  function detectInitialLang() {
    try {
      var params = new URLSearchParams(window.location.search);
      var qLang = params.get('lang');
      if (qLang && SUPPORTED[qLang.toLowerCase()]) {
        return qLang.toLowerCase();
      }
    } catch (_err) {
      // Ignore URLSearchParams errors on older browsers
    }

    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED[saved]) {
        return saved;
      }
    } catch (_err) {
      // Ignore storage errors in private browsing
    }

    var navLang = (navigator.language || '').toLowerCase();
    if (/^(ru|uk|be|kk)/.test(navLang)) {
      return 'ru';
    }
    return 'en';
  }

  function applyLang(lang) {
    var safeLang = SUPPORTED[lang] ? lang : 'en';
    document.body.setAttribute('data-lang', safeLang);
    document.documentElement.setAttribute('lang', safeLang);

    var buttons = document.querySelectorAll('[data-lang-btn]');
    for (var i = 0; i < buttons.length; i += 1) {
      var btn = buttons[i];
      var isActive = btn.getAttribute('data-lang-btn') === safeLang;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, safeLang);
    } catch (_err) {
      // Ignore storage write errors
    }
  }

  function initLangToggle() {
    var initial = detectInitialLang();
    applyLang(initial);

    var buttons = document.querySelectorAll('[data-lang-btn]');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].addEventListener('click', function () {
        var nextLang = this.getAttribute('data-lang-btn');
        applyLang(nextLang);
      });
    }
  }

  function fallbackCopyText(text) {
    return new Promise(function (resolve, reject) {
      try {
        var textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) {
          resolve();
        } else {
          reject(new Error('EXEC_COMMAND_FAILED'));
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopyText(text);
      });
    }
    return fallbackCopyText(text);
  }

  function setCopiedFeedback(btn) {
    var originalEn = btn.getAttribute('data-label-en') || btn.textContent;
    var originalRu = btn.getAttribute('data-label-ru') || originalEn;
    var currentLang = document.body.getAttribute('data-lang') === 'ru' ? 'ru' : 'en';

    btn.setAttribute('data-copied', 'true');
    btn.textContent = currentLang === 'ru' ? 'Скопировано!' : 'Copied!';

    window.setTimeout(function () {
      btn.removeAttribute('data-copied');
      var activeLang = document.body.getAttribute('data-lang') === 'ru' ? 'ru' : 'en';
      btn.textContent = activeLang === 'ru' ? originalRu : originalEn;
    }, 1800);
  }

  function initCopyButtons() {
    var buttons = document.querySelectorAll('[data-copy-target], [data-copy-text]');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].addEventListener('click', function () {
        var btn = this;
        var text = '';
        var targetId = btn.getAttribute('data-copy-target');
        if (targetId) {
          var targetEl = document.getElementById(targetId);
          text = targetEl ? (targetEl.textContent || '').trim() : '';
        } else {
          text = btn.getAttribute('data-copy-text') || '';
        }
        if (!text) return;

        copyToClipboard(text).then(function () {
          setCopiedFeedback(btn);
        }).catch(function () {
          // No-op if clipboard is blocked
        });
      });
    }
  }

  function init() {
    initLangToggle();
    initCopyButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
