/**
 * Cozy Voxel Worlds TV — Procedural WebAudio Ambient Synthesizer
 * 100% offline synthesized soundscapes with zero external audio files.
 * Zero ads, zero tracking, zero external dependencies, zero third-party trademarks.
 *
 * Channels: fire, rain, wind, stream, waves, whitenoise
 */
(function (root) {
  'use strict';

  var CHANNELS = ['fire', 'rain', 'wind', 'stream', 'waves', 'whitenoise'];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function getAudioContextCtor() {
    if (typeof root === 'undefined') return null;
    return root.AudioContext || root.webkitAudioContext || null;
  }

  // ---------------------------------------------------------------------------
  // Reusable Seamless Noise Buffer Generators (White, Pink, Brown)
  // ---------------------------------------------------------------------------
  function createNoiseBuffer(ctx, type, seconds) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * (seconds || 4)));
    var buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (var ch = 0; ch < 2; ch++) {
      var data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (var i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else if (type === 'pink') {
        // Paul Kellet refined pink noise filter
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (var j = 0; j < length; j++) {
          var white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
          b6 = white * 0.115926;
        }
      } else {
        // Warm brown noise
        var last = 0;
        for (var k = 0; k < length; k++) {
          var w = Math.random() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          data[k] = last * 3.2;
        }
      }
      // Subtle crossfade at loop seam for click-free looping
      var fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      for (var f = 0; f < fadeSamples; f++) {
        var t = f / fadeSamples;
        data[length - fadeSamples + f] =
          data[length - fadeSamples + f] * (1 - t) + data[f] * t;
      }
    }
    return buffer;
  }

  // ---------------------------------------------------------------------------
  // Audio Engine Factory
  // ---------------------------------------------------------------------------
  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var channelGains = {};
    var sources = [];
    var lfos = [];
    var buffers = {};
    var crackleTimer = null;
    var unlocked = false;
    var destroyed = false;
    var visibilityHandler = null;

    var state = {
      mix: {
        fire: 0,
        rain: 0,
        wind: 0,
        stream: 0,
        waves: 0,
        whitenoise: 0
      },
      masterVolume: 75,
      muted: false,
      sleepFade: 1
    };

    function computeMasterGain() {
      if (state.muted) return 0;
      return clamp(state.masterVolume / 100, 0, 1) * clamp(state.sleepFade, 0, 1);
    }

    function applyGainSmooth(param, target, timeConstant) {
      if (!ctx || !param) return;
      try {
        param.setTargetAtTime(Math.max(0, target), ctx.currentTime, timeConstant || 0.08);
      } catch (e) {
        // Ignore timing errors on tearing-down contexts
      }
    }

    function makeLoopingSource(buffer) {
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start(0);
      sources.push(src);
      return src;
    }

    function stopCrackle() {
      if (crackleTimer) {
        root.clearTimeout(crackleTimer);
        crackleTimer = null;
      }
    }

    function ensureCrackle() {
      if (destroyed || !ctx || !channelGains.fire) {
        stopCrackle();
        return;
      }
      if (state.muted || state.mix.fire <= 0.001) {
        stopCrackle();
        return;
      }
      if (!crackleTimer) {
        scheduleCrackle();
      }
    }

    function scheduleCrackle() {
      crackleTimer = null;
      if (destroyed || !ctx || !channelGains.fire) return;
      var fireLevel = state.mix.fire;
      if (state.muted || fireLevel <= 0.001) {
        return;
      }
      if (state.sleepFade > 0.02 && ctx.state === 'running') {
        try {
          var now = ctx.currentTime;
          var pop = ctx.createBufferSource();
          pop.buffer = buffers.white;
          var bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400 + Math.random() * 2800;
          bp.Q.value = 6 + Math.random() * 6;
          var g = ctx.createGain();
          var amp = (0.04 + Math.random() * 0.1) * fireLevel;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(amp, now + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025 + Math.random() * 0.035);
          pop.connect(bp);
          bp.connect(g);
          g.connect(channelGains.fire);
          pop.onended = function () {
            try { pop.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {}
          };
          pop.start(now, Math.random() * 2.5, 0.08);
        } catch (e) {
          // Safe no-op
        }
      }
      var nextMs = 110 + Math.random() * 480;
      crackleTimer = root.setTimeout(scheduleCrackle, nextMs);
    }

    function buildGraph() {
      buffers.white = createNoiseBuffer(ctx, 'white', 4);
      buffers.pink = createNoiseBuffer(ctx, 'pink', 4);
      buffers.brown = createNoiseBuffer(ctx, 'brown', 4);

      masterGain = ctx.createGain();
      masterGain.gain.value = computeMasterGain();
      masterGain.connect(ctx.destination);

      CHANNELS.forEach(function (ch) {
        var g = ctx.createGain();
        g.gain.value = 0;
        g.connect(masterGain);
        channelGains[ch] = g;
      });

      // 1. Fire — warm brown-noise hearth bed + crackle burst scheduler
      var fireSrc = makeLoopingSource(buffers.brown);
      var fireLp = ctx.createBiquadFilter();
      fireLp.type = 'lowpass';
      fireLp.frequency.value = 260;
      var fireBedGain = ctx.createGain();
      fireBedGain.gain.value = 0.85;
      fireSrc.connect(fireLp);
      fireLp.connect(fireBedGain);
      fireBedGain.connect(channelGains.fire);

      // 2. Rain — sculpted pink-noise rainfall bed + gentle high patter
      var rainSrc = makeLoopingSource(buffers.pink);
      var rainBp = ctx.createBiquadFilter();
      rainBp.type = 'bandpass';
      rainBp.frequency.value = 1450;
      rainBp.Q.value = 0.45;
      var rainShelf = ctx.createBiquadFilter();
      rainShelf.type = 'highshelf';
      rainShelf.frequency.value = 4200;
      rainShelf.gain.value = -5;
      var rainTrim = ctx.createGain();
      rainTrim.gain.value = 0.72;
      rainSrc.connect(rainBp);
      rainBp.connect(rainShelf);
      rainShelf.connect(rainTrim);
      rainTrim.connect(channelGains.rain);

      // 3. Wind — dual-LFO (0.07 Hz + 0.19 Hz) resonant bandpass sweep
      var windSrc = makeLoopingSource(buffers.pink);
      var windBp = ctx.createBiquadFilter();
      windBp.type = 'bandpass';
      windBp.frequency.value = 440;
      windBp.Q.value = 2.4;
      var windLfo1 = ctx.createOscillator();
      windLfo1.type = 'sine';
      windLfo1.frequency.value = 0.07;
      var windDepth1 = ctx.createGain();
      windDepth1.gain.value = 190;
      windLfo1.connect(windDepth1);
      windDepth1.connect(windBp.frequency);
      windLfo1.start(0);
      var windLfo2 = ctx.createOscillator();
      windLfo2.type = 'sine';
      windLfo2.frequency.value = 0.19;
      var windDepth2 = ctx.createGain();
      windDepth2.gain.value = 75;
      windLfo2.connect(windDepth2);
      windDepth2.connect(windBp.frequency);
      windLfo2.start(0);
      lfos.push(windLfo1, windLfo2);
      var windTrim = ctx.createGain();
      windTrim.gain.value = 0.68;
      windSrc.connect(windBp);
      windBp.connect(windTrim);
      windTrim.connect(channelGains.wind);

      // 4. Stream — multi-band modulated babbling brook
      var streamSrc1 = makeLoopingSource(buffers.pink);
      var streamBp1 = ctx.createBiquadFilter();
      streamBp1.type = 'bandpass';
      streamBp1.frequency.value = 620;
      streamBp1.Q.value = 1.6;
      var streamLfo1 = ctx.createOscillator();
      streamLfo1.type = 'sine';
      streamLfo1.frequency.value = 0.34;
      var streamD1 = ctx.createGain();
      streamD1.gain.value = 180;
      streamLfo1.connect(streamD1);
      streamD1.connect(streamBp1.frequency);
      streamLfo1.start(0);
      var streamSrc2 = makeLoopingSource(buffers.white);
      var streamBp2 = ctx.createBiquadFilter();
      streamBp2.type = 'bandpass';
      streamBp2.frequency.value = 1900;
      streamBp2.Q.value = 2.1;
      var streamLfo2 = ctx.createOscillator();
      streamLfo2.type = 'sine';
      streamLfo2.frequency.value = 0.58;
      var streamD2 = ctx.createGain();
      streamD2.gain.value = 420;
      streamLfo2.connect(streamD2);
      streamD2.connect(streamBp2.frequency);
      streamLfo2.start(0);
      lfos.push(streamLfo1, streamLfo2);
      var sTrim1 = ctx.createGain();
      sTrim1.gain.value = 0.48;
      var sTrim2 = ctx.createGain();
      sTrim2.gain.value = 0.08;
      streamSrc1.connect(streamBp1);
      streamBp1.connect(sTrim1);
      sTrim1.connect(channelGains.stream);
      streamSrc2.connect(streamBp2);
      streamBp2.connect(sTrim2);
      sTrim2.connect(channelGains.stream);

      // 5. Waves — slow ocean surf envelope (0.11 Hz LFO)
      var waveSrc = makeLoopingSource(buffers.brown);
      var waveLp = ctx.createBiquadFilter();
      waveLp.type = 'lowpass';
      waveLp.frequency.value = 340;
      var waveModGain = ctx.createGain();
      waveModGain.gain.value = 0.5;
      var waveLfo = ctx.createOscillator();
      waveLfo.type = 'sine';
      waveLfo.frequency.value = 0.11;
      var waveFreqDepth = ctx.createGain();
      waveFreqDepth.gain.value = 210;
      var waveAmpDepth = ctx.createGain();
      waveAmpDepth.gain.value = 0.36;
      waveLfo.connect(waveFreqDepth);
      waveFreqDepth.connect(waveLp.frequency);
      waveLfo.connect(waveAmpDepth);
      waveAmpDepth.connect(waveModGain.gain);
      waveLfo.start(0);
      lfos.push(waveLfo);
      waveSrc.connect(waveLp);
      waveLp.connect(waveModGain);
      waveModGain.connect(channelGains.waves);

      // 6. Whitenoise — warm lowpass-softened (3.4 kHz) sleep noise
      var wnSrc = makeLoopingSource(buffers.white);
      var wnLp = ctx.createBiquadFilter();
      wnLp.type = 'lowpass';
      wnLp.frequency.value = 3400;
      var wnTrim = ctx.createGain();
      wnTrim.gain.value = 0.18;
      wnSrc.connect(wnLp);
      wnLp.connect(wnTrim);
      wnTrim.connect(channelGains.whitenoise);

      // Apply any mix set before unlock
      CHANNELS.forEach(function (ch) {
        applyGainSmooth(channelGains[ch].gain, state.mix[ch], 0.12);
      });

      ensureCrackle();
    }

    function bindVisibility() {
      if (visibilityHandler || typeof document === 'undefined' || !document.addEventListener) return;
      visibilityHandler = function () {
        if (destroyed || !ctx) return;
        try {
          if (document.hidden) {
            stopCrackle();
            if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
              ctx.suspend().catch(function () {});
            }
          } else if (unlocked && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().then(function () {
              ensureCrackle();
            }).catch(function () {});
          }
        } catch (e) {}
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    }

    function unlock() {
      if (destroyed) return false;
      var Ctor = getAudioContextCtor();
      if (!Ctor) return false;
      try {
        if (!ctx) {
          ctx = new Ctor();
          buildGraph();
          bindVisibility();
        }
        // Play a 1-sample silent buffer to satisfy strict autoplay policies
        try {
          var silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          var silentSrc = ctx.createBufferSource();
          silentSrc.buffer = silentBuf;
          silentSrc.connect(ctx.destination);
          silentSrc.onended = function () {
            try { silentSrc.disconnect(); } catch (e) {}
          };
          silentSrc.start(0);
        } catch (e) {}

        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().then(function () {
            if (!destroyed) {
              unlocked = true;
              ensureCrackle();
            }
          }).catch(function () {});
        } else {
          unlocked = true;
          ensureCrackle();
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function setMix(soundsObj) {
      if (!soundsObj || typeof soundsObj !== 'object') return;
      CHANNELS.forEach(function (ch) {
        if (soundsObj[ch] != null) {
          var v = Number(soundsObj[ch]);
          if (v > 1) v = v / 100; // accept either 0..1 or 0..100 gracefully
          state.mix[ch] = clamp(isNaN(v) ? 0 : v, 0, 1);
          if (channelGains[ch]) {
            applyGainSmooth(channelGains[ch].gain, state.mix[ch], 0.1);
          }
        }
      });
      ensureCrackle();
    }

    function setMasterVolume(vol0to100) {
      var v = Number(vol0to100);
      state.masterVolume = clamp(isNaN(v) ? 75 : v, 0, 100);
      if (masterGain) {
        applyGainSmooth(masterGain.gain, computeMasterGain(), 0.08);
      }
    }

    function setMuted(bool) {
      state.muted = !!bool;
      if (masterGain) {
        applyGainSmooth(masterGain.gain, computeMasterGain(), 0.06);
      }
      ensureCrackle();
    }

    function setSleepFade(factor0to1) {
      var f = Number(factor0to1);
      state.sleepFade = clamp(isNaN(f) ? 1 : f, 0, 1);
      if (masterGain) {
        applyGainSmooth(masterGain.gain, computeMasterGain(), 0.15);
      }
    }

    function playFocusChime(phase) {
      if (destroyed || !ctx || !masterGain || state.muted) return false;
      if (ctx.state !== 'running' || computeMasterGain() <= 0.001) return false;
      var notes = phase === 'break' ? [528, 660] : [440, 587];
      var now = ctx.currentTime;
      try {
        for (var i = 0; i < notes.length; i++) {
          (function (freq, startAt) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, startAt);

            g.gain.setValueAtTime(0.0001, startAt);
            g.gain.linearRampToValueAtTime(0.18, startAt + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.35);

            osc.connect(g);
            g.connect(masterGain);
            osc.onended = function () {
              try {
                osc.disconnect();
                g.disconnect();
              } catch (e) {}
            };
            osc.start(startAt);
            osc.stop(startAt + 1.4);
          })(notes[i], now + i * 0.24);
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function destroy() {
      destroyed = true;
      stopCrackle();
      if (visibilityHandler && typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      sources.forEach(function (s) {
        try { s.stop(); } catch (e) {}
      });
      lfos.forEach(function (l) {
        try { l.stop(); } catch (e) {}
      });
      sources = [];
      lfos = [];
      channelGains = {};
      if (ctx) {
        try { ctx.close(); } catch (e) {}
        ctx = null;
      }
      unlocked = false;
    }

    function getState() {
      return {
        unlocked: unlocked,
        mix: Object.assign({}, state.mix),
        masterVolume: state.masterVolume,
        muted: state.muted,
        sleepFade: state.sleepFade
      };
    }

    return {
      unlock: unlock,
      isUnlocked: function () { return unlocked; },
      setMix: setMix,
      setMasterVolume: setMasterVolume,
      setMuted: setMuted,
      setSleepFade: setSleepFade,
      playFocusChime: playFocusChime,
      destroy: destroy,
      getState: getState
    };
  }

  root.CozyAudioEngine = {
    CHANNELS: CHANNELS,
    createAudioEngine: createAudioEngine
  };
})(typeof window !== 'undefined' ? window : globalThis);
