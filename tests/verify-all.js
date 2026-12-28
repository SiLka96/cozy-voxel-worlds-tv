#!/usr/bin/env node
'use strict';

/**
 * Cozy Voxel Worlds TV v1.0.0 — Automated QA & Security Verification Suite
 * Zero external dependencies. Runs on Node.js >= 18.
 *
 * Exit code 0 if all checks pass, non-zero if any check fails.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// Minimal structured test runner
// ---------------------------------------------------------------------------
const state = {
  currentSuite: '',
  passed: 0,
  failed: 0,
  skipped: 0,
  failures: []
};

function skip(name, reason) {
  state.skipped += 1;
  console.log('  [SKIP] ' + name + (reason ? ' — ' + reason : ''));
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function listFilesRecursive(dir, baseDir) {
  const rootBase = baseDir || dir;
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push.apply(out, listFilesRecursive(full, rootBase));
    } else if (entry.isFile()) {
      out.push(path.relative(rootBase, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function suite(name) {
  state.currentSuite = name;
  console.log('\n[' + name + ']');
}

async function test(name, fn) {
  try {
    await fn();
    state.passed += 1;
    console.log('  PASS  ' + name);
  } catch (err) {
    state.failed += 1;
    const message = err && err.message ? err.message : String(err);
    state.failures.push({ suite: state.currentSuite, name: name, message: message });
    console.log('  FAIL  ' + name);
    console.log('        -> ' + message);
  }
}

// ---------------------------------------------------------------------------
// Helpers: FS scanning, HTTP requests, ZIP reading, PNG IHDR reading
// ---------------------------------------------------------------------------
const TEXT_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.svg', '.md',
  '.txt', '.xml', '.yml', '.yaml', '.py', '.kt', '.kts', '.gradle',
  '.brs', '.swift', '.properties', '.webmanifest', '.plist', '.sh'
]);

function walkFiles(targetPath, collector) {
  if (!fs.existsSync(targetPath)) return;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    collector.push(targetPath);
    return;
  }
  if (!stat.isDirectory()) return;
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.git') {
      continue;
    }
    walkFiles(path.join(targetPath, entry.name), collector);
  }
}

function isTextFile(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (base === 'manifest' || base === 'control' || base === 'license') return true;
  return TEXT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function httpRequest(port, reqPath, options) {
  const opts = options || {};
  return new Promise(function (resolve, reject) {
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: reqPath,
      method: opts.method || 'GET',
      headers: opts.headers || {}
    }, function (res) {
      const chunks = [];
      res.on('data', function (chunk) { chunks.push(chunk); });
      res.on('end', function () {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8')
        });
      });
    });
    req.on('error', reject);
    if (opts.body !== undefined) {
      req.write(opts.body);
    }
    req.end();
  });
}

function sendRawPathRequest(port, rawPath) {
  const net = require('net');
  return new Promise(function (resolve, reject) {
    const socket = net.connect({ host: '127.0.0.1', port: port }, function () {
      socket.write(
        'GET ' + rawPath + ' HTTP/1.1\r\n' +
        'Host: 127.0.0.1:' + port + '\r\n' +
        'Connection: close\r\n\r\n'
      );
    });
    const chunks = [];
    socket.on('data', function (chunk) { chunks.push(chunk); });
    socket.on('end', function () {
      const raw = Buffer.concat(chunks).toString('utf8');
      const m = /^HTTP\/1\.\d\s+(\d+)/.exec(raw);
      resolve(m ? Number(m[1]) : 0);
    });
    socket.on('error', reject);
  });
}

function openSseAndWaitFirstState(port) {
  return new Promise(function (resolve, reject) {
    let settled = false;
    let buffer = '';
    const events = [];
    const waiters = [];

    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: '/api/events',
      method: 'GET',
      headers: { Accept: 'text/event-stream' }
    }, function (res) {
      res.setEncoding('utf8');
      res.on('data', function (chunk) {
        buffer += chunk;
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          const frame = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          if (frame.indexOf('event: state') !== -1) {
            const lines = frame.split('\n').map(function (line) { return line.replace(/\r$/, ''); });
            const hasExactEventState = lines.indexOf('event: state') !== -1;
            const dataLine = lines.find(function (line) {
              return line.indexOf('data:') === 0;
            });
            if (hasExactEventState && dataLine) {
              const jsonText = dataLine.slice(5).trim();
              try {
                const parsed = JSON.parse(jsonText);
                events.push({ eventName: 'state', data: parsed });
                if (!settled) {
                  settled = true;
                  resolve({
                    initialEventName: 'state',
                    initial: parsed,
                    status: res.statusCode,
                    waitForNextEvent: function (timeoutMs) {
                      if (events.length > 1) {
                        return Promise.resolve(events[events.length - 1]);
                      }
                      return new Promise(function (resWait, rejWait) {
                        const timer = setTimeout(function () {
                          rejWait(new Error('Timed out waiting for broadcast SSE event'));
                        }, timeoutMs || 3000);
                        waiters.push(function (ev) {
                          clearTimeout(timer);
                          resWait(ev);
                        });
                      });
                    },
                    close: function () {
                      req.destroy();
                    }
                  });
                } else {
                  while (waiters.length > 0) {
                    const cb = waiters.shift();
                    cb({ eventName: 'state', data: parsed });
                  }
                }
              } catch (err) {
                if (!settled) {
                  settled = true;
                  reject(err);
                }
              }
            }
          }
          sepIdx = buffer.indexOf('\n\n');
        }
      });
    });

    req.on('error', function (err) {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    req.setTimeout(4000, function () {
      if (!settled) {
        settled = true;
        req.destroy();
        reject(new Error('Timed out waiting for initial SSE state event'));
      }
    });
    req.end();
  });
}

function readZipEntries(zipPath) {
  const buf = fs.readFileSync(zipPath);
  const entries = new Map();
  let offset = 0;

  // Walk Central Directory if present (reliable even with data descriptors)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const cdCount = buf.readUInt16LE(eocdOffset + 10);
    let cdOffset = buf.readUInt32LE(eocdOffset + 16);
    for (let idx = 0; idx < cdCount; idx += 1) {
      if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) break;
      const method = buf.readUInt16LE(cdOffset + 10);
      const compSize = buf.readUInt32LE(cdOffset + 20);
      const nameLen = buf.readUInt16LE(cdOffset + 28);
      const extraLen = buf.readUInt16LE(cdOffset + 30);
      const commentLen = buf.readUInt16LE(cdOffset + 32);
      const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
      const name = buf.toString('utf8', cdOffset + 46, cdOffset + 46 + nameLen).replace(/\\/g, '/');

      let content = null;
      if (localHeaderOffset + 30 <= buf.length && buf.readUInt32LE(localHeaderOffset) === 0x04034b50) {
        const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
        const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
        const slice = buf.subarray(dataStart, dataStart + compSize);
        if (method === 0) {
          content = slice;
        } else if (method === 8) {
          try {
            content = zlib.inflateRawSync(slice);
          } catch (_err) {
            content = null;
          }
        }
      }
      entries.set(name, content);
      cdOffset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  // Fallback: walk local file headers
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.toString('utf8', offset + 30, offset + 30 + nameLen).replace(/\\/g, '/');
    const dataStart = offset + 30 + nameLen + extraLen;
    const slice = buf.subarray(dataStart, dataStart + compSize);
    let content = null;
    if (method === 0) {
      content = slice;
    } else if (method === 8) {
      try {
        content = zlib.inflateRawSync(slice);
      } catch (_err) {
        content = null;
      }
    }
    entries.set(name, content);
    offset = dataStart + compSize;
  }
  return entries;
}

function readPngDimensions(pngPath) {
  const buf = fs.readFileSync(pngPath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length >= 24, 'PNG too small: ' + pngPath);
  assert.ok(buf.subarray(0, 8).equals(sig), 'Invalid PNG magic bytes: ' + pngPath);
  const chunkType = buf.toString('ascii', 12, 16);
  assert.strictEqual(chunkType, 'IHDR', 'First PNG chunk must be IHDR: ' + pngPath);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

function verifyFinderCorner(modules, startRow, startCol) {
  for (let dr = 0; dr < 7; dr += 1) {
    for (let dc = 0; dc < 7; dc += 1) {
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      const expected = isBorder || isCenter;
      const actual = Boolean(modules[startRow + dr][startCol + dc]);
      assert.strictEqual(
        actual,
        expected,
        'Finder corner mismatch at (' + (startRow + dr) + ',' + (startCol + dc) + ')'
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Main test execution
// ---------------------------------------------------------------------------
async function main() {
  console.log('=== Cozy Voxel Worlds TV v1.0.0 — QA & Security Verification ===');

  // -------------------------------------------------------------------------
  // 1. Syntax & Module Compilation
  // -------------------------------------------------------------------------
  suite('1. Syntax & Module Compilation');

  const jsTargets = [path.join(ROOT, 'server.js')];
  const publicDir = path.join(ROOT, 'public');
  const scriptsDir = path.join(ROOT, 'scripts');

  if (fs.existsSync(publicDir)) {
    fs.readdirSync(publicDir).forEach(function (f) {
      if (f.endsWith('.js')) jsTargets.push(path.join(publicDir, f));
    });
  }
  if (fs.existsSync(scriptsDir)) {
    fs.readdirSync(scriptsDir).forEach(function (f) {
      if (f.endsWith('.js')) jsTargets.push(path.join(scriptsDir, f));
    });
  }
  const portalJsPath = path.join(publicDir, 'portal.js');
  if (jsTargets.indexOf(portalJsPath) === -1) {
    jsTargets.push(portalJsPath);
  }

  for (let i = 0; i < jsTargets.length; i += 1) {
    const filePath = jsTargets[i];
    const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
    await test('compiles ' + rel, function () {
      const code = fs.readFileSync(filePath, 'utf8');
      assert.ok(code.length > 0, rel + ' is empty');
      new vm.Script(code, { filename: filePath });
    });
  }

  // -------------------------------------------------------------------------
  // 2. Zero Third-Party Trademarks & Zero Ads Scan
  // -------------------------------------------------------------------------
  suite('2. Zero Third-Party Trademarks & Zero Ads Scan');

  // Dynamically assembled patterns from split segments so this file contains zero literal brand names.
  const trademarkPatterns = [
    new RegExp(['mi', 'ne', 'cr', 'aft'].join(''), 'i'),
    new RegExp(['mo', 'ja', 'ng'].join(''), 'i'),
    new RegExp(['cr', 'ee', 'pe', 'r'].join(''), 'i'),
    new RegExp(['en', 'de', 'rm', 'an'].join(''), 'i'),
    new RegExp(['ro', 'bl', 'ox'].join(''), 'i'),
    new RegExp(['\\b', 'le', 'go', '\\b'].join(''), 'i'),
    new RegExp(['te', 'rr', 'ar', 'ia'].join(''), 'i'),
    new RegExp(['fo', 'rt', 'ni', 'te'].join(''), 'i'),
    new RegExp(['ni', 'nt', 'en', 'do'].join(''), 'i'),
    new RegExp(['po', 'ke', 'mo', 'n'].join(''), 'i'),
    new RegExp(['st', 'ar', 'de', 'w'].join(''), 'i'),
    new RegExp(['an', 'im', 'al', '\\s+', 'cr', 'os', 'si', 'ng'].join(''), 'i')
  ];

  const adPatterns = [
    new RegExp(['ad', 'se', 'ns', 'e'].join(''), 'i'),
    new RegExp(['ad', 'mo', 'b'].join(''), 'i'),
    new RegExp(['do', 'ub', 'le', 'cl', 'ic', 'k'].join(''), 'i')
  ];

  const scanRoots = [
    path.join(ROOT, 'public'),
    path.join(ROOT, 'docs'),
    path.join(ROOT, 'platforms'),
    path.join(ROOT, 'scripts'),
    path.join(ROOT, 'server.js'),
    path.join(ROOT, 'package.json'),
    path.join(ROOT, 'README.md'),
    path.join(ROOT, '.github')
  ];

  const filesToScan = [];
  scanRoots.forEach(function (target) {
    walkFiles(target, filesToScan);
  });

  await test('zero third-party trademarks across ' + filesToScan.length + ' files', function () {
    const hits = [];
    for (let i = 0; i < filesToScan.length; i += 1) {
      const f = filesToScan[i];
      if (path.resolve(f) === path.resolve(__filename)) continue;
      if (!isTextFile(f)) continue;
      const content = fs.readFileSync(f, 'utf8');
      for (let p = 0; p < trademarkPatterns.length; p += 1) {
        const match = trademarkPatterns[p].exec(content);
        if (match) {
          hits.push(path.relative(ROOT, f).replace(/\\/g, '/') + ' (pattern #' + (p + 1) + ')');
        }
      }
    }
    assert.strictEqual(hits.length, 0, 'Trademark pattern violation(s) found: ' + hits.join(', '));
  });

  await test('zero ad SDKs or ad network references across project text files', function () {
    const hits = [];
    for (let i = 0; i < filesToScan.length; i += 1) {
      const f = filesToScan[i];
      if (path.resolve(f) === path.resolve(__filename)) continue;
      if (!isTextFile(f)) continue;
      const content = fs.readFileSync(f, 'utf8');
      for (let p = 0; p < adPatterns.length; p += 1) {
        const match = adPatterns[p].exec(content);
        if (match) {
          hits.push(path.relative(ROOT, f).replace(/\\/g, '/') + ' (ad pattern #' + (p + 1) + ')');
        }
      }
    }
    assert.strictEqual(hits.length, 0, 'Ad SDK violation(s) found: ' + hits.join(', '));
  });

  // -------------------------------------------------------------------------
  // 3. Product & Domain Rules
  // -------------------------------------------------------------------------
  suite('3. Product & Domain Rules');

  const CozyShared = require(path.join(ROOT, 'public', 'shared.js'));
  const CozyBilling = require(path.join(ROOT, 'public', 'billing.js'));
  const CozyQR = require(path.join(ROOT, 'public', 'qr.js'));
  const CozyI18n = require(path.join(ROOT, 'public', 'i18n.js'));

  await test('WORLDS has >= 12 worlds (expect 14: 3 Free + 11 Pro)', function () {
    assert.ok(Array.isArray(CozyShared.WORLDS), 'WORLDS must be an array');
    assert.ok(CozyShared.WORLDS.length >= 12, 'Expected >= 12 worlds');
    assert.strictEqual(CozyShared.WORLDS.length, 14, 'Expected 14 worlds');
    const freeCount = CozyShared.WORLDS.filter(function (w) { return w.free === true; }).length;
    const proCount = CozyShared.WORLDS.filter(function (w) { return w.free === false; }).length;
    assert.strictEqual(freeCount, 3, 'Expected 3 Free worlds');
    assert.strictEqual(proCount, 11, 'Expected 11 Pro worlds');
  });

  await test('FEATURED_WORLD_IDS has length 4 and all exist in WORLDS', function () {
    assert.strictEqual(CozyShared.FEATURED_WORLD_IDS.length, 4);
    CozyShared.FEATURED_WORLD_IDS.forEach(function (id) {
      assert.ok(CozyShared.getWorldById(id), 'Featured world missing: ' + id);
    });
  });

  await test('SOUND_CHANNELS contains all 6 channels', function () {
    const ids = CozyShared.SOUND_CHANNELS.map(function (c) { return c.id; });
    ['fire', 'rain', 'wind', 'stream', 'waves', 'whitenoise'].forEach(function (expected) {
      assert.ok(ids.indexOf(expected) !== -1, 'Missing sound channel: ' + expected);
    });
    assert.strictEqual(ids.length, 6);
  });

  await test('Required themed worlds are present', function () {
    const required = [
      'campfire-village',
      'floating-waterfall',
      'night-rain-train',
      'coral-reef',
      'mountain-cabin',
      'cyber-lofi-room',
      'space-station',
      'sakura-garden'
    ];
    required.forEach(function (id) {
      assert.ok(CozyShared.getWorldById(id), 'Missing required world: ' + id);
    });
  });

  await test('SLEEP_OPTIONS includes 15, 30, 60, 120', function () {
    [15, 30, 60, 120].forEach(function (m) {
      assert.ok(CozyShared.SLEEP_OPTIONS.indexOf(m) !== -1, 'Missing sleep option: ' + m);
    });
  });

  await test('TIME_MODES includes morning, day, sunset, night, auto', function () {
    const ids = CozyShared.TIME_MODES.map(function (t) { return t.id; });
    ['morning', 'day', 'sunset', 'night', 'auto'].forEach(function (mode) {
      assert.ok(ids.indexOf(mode) !== -1, 'Missing time mode: ' + mode);
    });
  });

  await test('Pricing regions define $1.99/mo, $9.99/yr, and Lifetime > yearly ($12.99–$16.99)', function () {
    const regions = Object.values(CozyShared.PRICING_REGIONS);
    assert.ok(regions.length >= 3, 'Expected multiple pricing regions');
    regions.forEach(function (r) {
      assert.strictEqual(r.monthlyPriceUsd, 1.99, r.id + ' monthly should be 1.99');
      assert.strictEqual(r.yearlyPriceUsd, 9.99, r.id + ' yearly should be 9.99');
      assert.ok(
        r.lifetimePriceUsd > r.yearlyPriceUsd && r.lifetimePriceUsd >= 12.99 && r.lifetimePriceUsd <= 16.99,
        r.id + ' lifetime out of range: ' + r.lifetimePriceUsd
      );
    });
  });

  await test('public/tv.js handles Tizen Back (10009), webOS Back (461), and #screensaver', function () {
    const tvJs = fs.readFileSync(path.join(ROOT, 'public', 'tv.js'), 'utf8');
    assert.ok(tvJs.indexOf('10009') !== -1, 'Missing Samsung Tizen Back keyCode 10009');
    assert.ok(tvJs.indexOf('461') !== -1, 'Missing LG webOS Back keyCode 461');
    assert.ok(tvJs.indexOf('#screensaver') !== -1, 'Missing #screensaver hash handling');
  });

  await test('public/i18n.js exposes t() with both ru and en dictionaries', function () {
    assert.strictEqual(typeof CozyI18n.t, 'function');
    assert.ok(CozyI18n.DICTS && CozyI18n.DICTS.ru && CozyI18n.DICTS.en);
    const ruKeys = Object.keys(CozyI18n.DICTS.ru);
    const enKeys = Object.keys(CozyI18n.DICTS.en);
    assert.ok(ruKeys.length > 50, 'RU dict should be populated');
    assert.ok(enKeys.length > 50, 'EN dict should be populated');
    assert.notStrictEqual(CozyI18n.t('tabCollection', 'ru'), 'tabCollection');
    assert.notStrictEqual(CozyI18n.t('tabCollection', 'en'), 'tabCollection');
  });

  // -------------------------------------------------------------------------
  // 4. Billing Gating, 15s Live Demo & Parental Gate Unit Tests
  // -------------------------------------------------------------------------
  suite('4. Billing Gating, 15s Live Demo & Parental Gate Unit Tests');

  await test('Free state rejects Pro world with 403 PRO_REQUIRED', function () {
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { worldId: 'night-rain-train' }, { now: 1000 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.error, 'PRO_REQUIRED');
  });

  await test('Free state rejects timeOfDay: auto with 403', function () {
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { timeOfDay: 'auto' }, { now: 1000 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.error, 'PRO_REQUIRED');
  });

  await test('Free state rejects sequencerMinutes > 0 with 403', function () {
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { sequencerMinutes: 5 }, { now: 1000 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.error, 'PRO_REQUIRED');
  });

  await test('Free state rejects custom sounds with 403', function () {
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { sounds: { rain: 80 } }, { now: 1000 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.error, 'PRO_REQUIRED');
  });

  await test('Free state rejects direct isPro: true with 403 BILLING_ENDPOINT_REQUIRED', function () {
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { isPro: true }, { now: 1000 });
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.error, 'BILLING_ENDPOINT_REQUIRED');
  });

  await test('Free state allows startDemoWorldId with exact 15000ms window', function () {
    const now = 1700000000000;
    const freeState = CozyShared.createDefaultState();
    const res = CozyShared.applyStatePatch(freeState, { startDemoWorldId: 'night-rain-train' }, { now: now });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.state.demoWorldId, 'night-rain-train');
    assert.strictEqual(res.state.demoEndsAt - now, 15000);
  });

  await test('createParentalChallenge() generates arithmetic challenge with 4 unique options', function () {
    const challenge = CozyBilling.createParentalChallenge();
    assert.ok(challenge.question && typeof challenge.question === 'string');
    assert.ok(Number.isFinite(challenge.answer));
    assert.ok(Array.isArray(challenge.options) && challenge.options.length === 4);
    assert.strictEqual(new Set(challenge.options).size, 4, 'All 4 options must be unique');
    assert.ok(challenge.options.indexOf(challenge.answer) !== -1, 'Options must include answer');
    assert.strictEqual(CozyBilling.verifyParentalAnswer(challenge, challenge.answer), true);
    assert.strictEqual(CozyBilling.verifyParentalAnswer(challenge, challenge.answer + 1), false);
  });

  await test('CozyBilling.unlockPro() offline fallback (no fetch) returns { ok: false, isPro: false }', async function () {
    const prevFetch = global.fetch;
    global.fetch = undefined;
    try {
      const res = await CozyBilling.unlockPro('cozy_pro_lifetime', { offlineFallback: true });
      assert.strictEqual(res.ok, false, 'Expected ok: false when fetch is unavailable');
      assert.strictEqual(res.isPro, false, 'Expected isPro: false when fetch is unavailable');
    } finally {
      global.fetch = prevFetch;
    }
  });

  await test('applyStatePatch with lockSoundMix: true (Pro) preserves sounds across worldId change', function () {
    const proState = CozyShared.createDefaultState();
    proState.isPro = true;
    proState.lockSoundMix = true;
    proState.sounds = { fire: 12, rain: 88, wind: 23, stream: 44, waves: 55, whitenoise: 66 };
    const savedMix = Object.assign({}, proState.sounds);
    const res = CozyShared.applyStatePatch(proState, { worldId: 'night-rain-train' }, { now: 1000 });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.state.worldId, 'night-rain-train');
    assert.deepStrictEqual(res.state.sounds, savedMix, 'Expected sound mix to stay locked across worldId change');
  });

  await test('Sound presets CRUD (saveSoundPreset / applySoundPresetId / deleteSoundPresetId) in Pro', function () {
    const proState = CozyShared.createDefaultState();
    proState.isPro = true;
    proState.sounds = { fire: 70, rain: 40, wind: 10, stream: 0, waves: 0, whitenoise: 15 };

    const saved = CozyShared.applyStatePatch(
      proState,
      { saveSoundPreset: { id: 'qa_preset_1', name: 'QA Cozy Mix' } },
      { now: 2000 }
    );
    assert.strictEqual(saved.ok, true);
    assert.strictEqual(saved.state.soundPresets.length, 1);
    assert.strictEqual(saved.state.soundPresets[0].id, 'qa_preset_1');

    const changed = CozyShared.applyStatePatch(
      saved.state,
      { sounds: { fire: 5, rain: 5, wind: 5, stream: 5, waves: 5, whitenoise: 5 } },
      { now: 2100 }
    );
    assert.strictEqual(changed.ok, true);
    assert.strictEqual(changed.state.sounds.fire, 5);

    const applied = CozyShared.applyStatePatch(
      changed.state,
      { applySoundPresetId: 'qa_preset_1' },
      { now: 2200 }
    );
    assert.strictEqual(applied.ok, true);
    assert.strictEqual(applied.state.sounds.fire, 70);
    assert.strictEqual(applied.state.sounds.rain, 40);

    const deleted = CozyShared.applyStatePatch(
      applied.state,
      { deleteSoundPresetId: 'qa_preset_1' },
      { now: 2300 }
    );
    assert.strictEqual(deleted.ok, true);
    assert.strictEqual(deleted.state.soundPresets.length, 0);
  });

  await test('computeFocusTick transitions work -> break when now >= state.focusEndsAt', function () {
    const base = CozyShared.createDefaultState();
    base.focusMode = '25_5';
    base.focusPhase = 'work';
    base.focusEndsAt = 50000;

    const before = CozyShared.computeFocusTick(base, 49999);
    assert.strictEqual(before.transitioned, false);
    assert.strictEqual(before.focusPhase, 'work');

    const after = CozyShared.computeFocusTick(base, 50000);
    assert.strictEqual(after.transitioned, true);
    assert.strictEqual(after.focusPhase, 'break');
    assert.strictEqual(after.focusEndsAt, 50000 + 5 * 60000);
  });

  await test('weatherOverride (snow in Pro), eveningRitual: true, and favorites work (favorites in Free)', function () {
    const freeState = CozyShared.createDefaultState();
    const favRes = CozyShared.applyStatePatch(
      freeState,
      { favorites: ['campfire-village'] },
      { now: 3000 }
    );
    assert.strictEqual(favRes.ok, true, 'favorites must work in Free tier');
    assert.deepStrictEqual(favRes.state.favorites, ['campfire-village']);

    const proState = CozyShared.createDefaultState();
    proState.isPro = true;
    const envRes = CozyShared.applyStatePatch(
      proState,
      { weatherOverride: 'snow', eveningRitual: true },
      { now: 3100 }
    );
    assert.strictEqual(envRes.ok, true);
    assert.strictEqual(envRes.state.weatherOverride, 'snow');
    assert.strictEqual(envRes.state.eveningRitual, true);
  });

  // -------------------------------------------------------------------------
  // 5. Offline QR Generator Check
  // -------------------------------------------------------------------------
  suite('5. Offline QR Generator Check');

  await test('encodeMatrix returns square matrix with valid 7x7 finder corners', function () {
    const encoded = CozyQR.encodeMatrix('http://192.168.1.42:3838/remote');
    assert.ok(encoded && Array.isArray(encoded.modules));
    assert.strictEqual(encoded.modules.length, encoded.size);
    encoded.modules.forEach(function (row) {
      assert.strictEqual(row.length, encoded.size);
    });
    assert.ok(encoded.size >= 21, 'QR size must be at least 21x21');
    verifyFinderCorner(encoded.modules, 0, 0);
    verifyFinderCorner(encoded.modules, 0, encoded.size - 7);
    verifyFinderCorner(encoded.modules, encoded.size - 7, 0);
  });

  await test('renderSvg returns valid <svg>...</svg> markup', function () {
    const svg = CozyQR.renderSvg('http://192.168.1.42:3838/remote', { size: 220 });
    assert.strictEqual(typeof svg, 'string');
    assert.ok(svg.startsWith('<svg '), 'SVG must start with <svg ');
    assert.ok(svg.endsWith('</svg>'), 'SVG must end with </svg>');
    assert.ok(svg.indexOf('<rect ') !== -1, 'SVG must contain rect elements');
  });

  // -------------------------------------------------------------------------
  // 6. Live HTTP / SSE / Security Integration Tests
  // -------------------------------------------------------------------------
  suite('6. Live HTTP / SSE / Security Integration Tests');

  const { createCozyServer } = require(path.join(ROOT, 'server.js'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-voxel-test-'));
  const serverInstance = createCozyServer({ port: 0, dataDir: tmpDir });

  try {
    const info = await serverInstance.start();
    const port = info.port;

    for (const page of [
      '/',
      '/remote',
      '/privacy.html',
      '/terms.html',
      '/about',
      '/about.html',
      '/install',
      '/install.html',
      '/obtainium.json',
      '/robots.txt',
      '/sitemap.xml'
    ]) {
      await test('GET ' + page + ' returns 200 with security headers', async function () {
        const res = await httpRequest(port, page);
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
        assert.ok(res.headers['content-security-policy'], 'Missing Content-Security-Policy header');
        assert.ok(res.body.length > 20, 'Response body unexpectedly small');
      });
    }

    await test('GET /obtainium.json returns valid JSON for com.cozyvoxel.worlds', async function () {
      const res = await httpRequest(port, '/obtainium.json');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
      const data = JSON.parse(res.body);
      const appEntry = (Array.isArray(data.apps) && data.apps[0]) ? data.apps[0] : data;
      assert.strictEqual(appEntry.id, 'com.cozyvoxel.worlds');
      assert.ok(typeof appEntry.url === 'string' && appEntry.url.indexOf('https://') === 0, 'Expected https url in obtainium.json');
    });

    await test('GET /api/info returns app metadata and valid remoteUrl', async function () {
      const res = await httpRequest(port, '/api/info');
      assert.strictEqual(res.status, 200);
      const data = JSON.parse(res.body);
      assert.strictEqual(data.appId, 'com.cozyvoxel.worlds');
      assert.strictEqual(data.version, '1.0.0');
      assert.ok(typeof data.remoteUrl === 'string' && /^http:\/\/.+:\d+\/remote$/.test(data.remoteUrl));
    });

    await test('GET /api/state starts in Free state (isPro === false)', async function () {
      const res = await httpRequest(port, '/api/state');
      assert.strictEqual(res.status, 200);
      const data = JSON.parse(res.body);
      assert.strictEqual(data.ok, true);
      assert.strictEqual(data.state.isPro, false);
    });

    await test('SSE GET /api/events sends initial named event: state and broadcasts POST /api/state', async function () {
      const sse = await openSseAndWaitFirstState(port);
      try {
        assert.strictEqual(sse.status, 200);
        assert.strictEqual(sse.initialEventName, 'state', 'Initial SSE frame must be named event: state');
        assert.strictEqual(sse.initial.worldId, 'campfire-village');
        const nextPromise = sse.waitForNextEvent(3000);
        const postRes = await httpRequest(port, '/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brightness: 80 })
        });
        assert.strictEqual(postRes.status, 200);
        const broadcasted = await nextPromise;
        assert.strictEqual(broadcasted.eventName, 'state', 'Broadcast SSE frame must be named event: state');
        assert.strictEqual(broadcasted.data.brightness, 80);
      } finally {
        sse.close();
      }
    });

    await test('POST /api/state blocks Pro world (403) and isPro spoof (403)', async function () {
      const proWorldRes = await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worldId: 'night-rain-train' })
      });
      assert.strictEqual(proWorldRes.status, 403);

      const spoofRes = await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPro: true })
      });
      assert.strictEqual(spoofRes.status, 403);
    });

    await test('Billing challenge -> wrong answer 403 -> valid unlock 200 -> Pro works -> reset reverts', async function () {
      // Challenge 1: wrong answer
      const ch1Res = await httpRequest(port, '/api/billing/challenge', { method: 'POST' });
      assert.strictEqual(ch1Res.status, 200);
      const ch1 = JSON.parse(ch1Res.body);
      assert.ok(ch1.challengeId && Array.isArray(ch1.options) && ch1.options.length === 4);

      const wrongRes = await httpRequest(port, '/api/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skuId: 'cozy_pro_lifetime',
          challengeId: ch1.challengeId,
          answer: -99999
        })
      });
      assert.strictEqual(wrongRes.status, 403);

      // Challenge 2: solve arithmetic question from server
      const ch2Res = await httpRequest(port, '/api/billing/challenge', { method: 'POST' });
      assert.strictEqual(ch2Res.status, 200);
      const ch2 = JSON.parse(ch2Res.body);

      const expr = ch2.question
        .replace('= ?', '')
        .replace(/×/g, '*')
        .replace(/−/g, '-')
        .trim();
      assert.ok(/^[0-9+\-*\s]+$/.test(expr), 'Unexpected challenge expression: ' + expr);
      const expectedAnswer = Function('return (' + expr + ')')();

      const unlockRes = await httpRequest(port, '/api/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skuId: 'cozy_pro_lifetime',
          challengeId: ch2.challengeId,
          answer: expectedAnswer
        })
      });
      assert.strictEqual(unlockRes.status, 200);
      const unlocked = JSON.parse(unlockRes.body);
      assert.strictEqual(unlocked.state.isPro, true);

      // Pro world and custom mixer should now succeed
      const proOkRes = await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worldId: 'night-rain-train', sounds: { rain: 90, fire: 35 } })
      });
      assert.strictEqual(proOkRes.status, 200);
      const proOk = JSON.parse(proOkRes.body);
      assert.strictEqual(proOk.state.worldId, 'night-rain-train');
      assert.strictEqual(proOk.state.sounds.rain, 90);

      // Reset reverts to Free
      const resetRes = await httpRequest(port, '/api/billing/reset', { method: 'POST' });
      assert.strictEqual(resetRes.status, 200);
      const resetData = JSON.parse(resetRes.body);
      assert.strictEqual(resetData.state.isPro, false);
      assert.strictEqual(resetData.state.worldId, 'campfire-village');
    });

    await test('Path traversal (/../package.json) returns 403 or 404', async function () {
      const status = await sendRawPathRequest(port, '/../package.json');
      assert.ok(status === 403 || status === 404, 'Expected 403 or 404, got ' + status);
    });

    await test('POST /api/billing/unlock with fake platformReceipt and no challenge returns 403', async function () {
      const res = await httpRequest(port, '/api/billing/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skuId: 'cozy_pro_lifetime',
          platformReceipt: 'fake-receipt'
        })
      });
      assert.strictEqual(res.status, 403, 'Expected 403 for fake receipt without challenge, got ' + res.status);
    });

    await test('Oversized payload (> 16384 bytes) returns 413', async function () {
      const bigBody = JSON.stringify({ pad: 'a'.repeat(17000) });
      const res = await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bigBody)
        },
        body: bigBody
      });
      assert.strictEqual(res.status, 413);
    });

    await test('Invalid JSON returns 400', async function () {
      const res = await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not-valid-json'
      });
      assert.strictEqual(res.status, 400);
    });

    await test('Prototype pollution payload does not pollute Object.prototype', async function () {
      await httpRequest(port, '/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"__proto__":{"polluted":true},"brightness":85}'
      });
      assert.strictEqual(({}).polluted, undefined);
      assert.strictEqual(Object.prototype.polluted, undefined);
    });
  } finally {
    await serverInstance.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // -------------------------------------------------------------------------
  // 7. Multi-Platform Packages & Store PNG Assets Verification
  // -------------------------------------------------------------------------
  suite('7. Multi-Platform Packages & Store PNG Assets Verification');

  const releasesDir = path.join(ROOT, 'releases');
  const expectedReleases = [
    'CozyVoxelWorlds-1.0.0.wgt',
    'com.cozyvoxel.worlds_1.0.0_all.ipk',
    'cozy-voxel-worlds-android-tv-project-v1.0.0.zip',
    'cozy-voxel-worlds-roku-channel-v1.0.0.zip',
    'cozy-voxel-worlds-roku-screensaver-v1.0.0.zip',
    'cozy-voxel-worlds-store-kit-v1.0.0.zip',
    'cozy-voxel-worlds-web-pwa-v1.0.0.zip',
    'SHA256SUMS.txt'
  ];

  await test('All 7 release packages + SHA256SUMS.txt exist and are non-empty (zero tvOS)', function () {
    expectedReleases.forEach(function (name) {
      const p = path.join(releasesDir, name);
      assert.ok(fs.existsSync(p), 'Missing release artifact: ' + name);
      assert.ok(fs.statSync(p).size > 0, 'Empty release artifact: ' + name);
    });
    const allFiles = fs.readdirSync(releasesDir);
    const tvosFiles = allFiles.filter(function (f) { return /tvos/i.test(f); });
    assert.strictEqual(tvosFiles.length, 0, 'Unexpected tvOS file(s) in releases/: ' + tvosFiles.join(', '));
  });

  await test('CozyVoxelWorlds-1.0.0.wgt starts with ZIP magic PK\\x03\\x04', function () {
    const fd = fs.openSync(path.join(releasesDir, 'CozyVoxelWorlds-1.0.0.wgt'), 'r');
    const header = Buffer.alloc(4);
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    assert.ok(header.equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])), 'Invalid WGT ZIP header');
  });

  await test('com.cozyvoxel.worlds_1.0.0_all.ipk starts with Debian ar magic !<arch>\\n', function () {
    const fd = fs.openSync(path.join(releasesDir, 'com.cozyvoxel.worlds_1.0.0_all.ipk'), 'r');
    const header = Buffer.alloc(8);
    fs.readSync(fd, header, 0, 8, 0);
    fs.closeSync(fd);
    assert.strictEqual(header.toString('ascii'), '!<arch>\n', 'Invalid IPK ar header');
  });

  await test('Roku Channel & Screensaver zips contain manifest, source/Main.brs, and RunScreenSaver', function () {
    const channelEntries = readZipEntries(path.join(releasesDir, 'cozy-voxel-worlds-roku-channel-v1.0.0.zip'));
    assert.ok(channelEntries.has('manifest'), 'Roku channel zip missing root manifest');
    assert.ok(channelEntries.has('source/Main.brs'), 'Roku channel zip missing source/Main.brs');

    const saverEntries = readZipEntries(path.join(releasesDir, 'cozy-voxel-worlds-roku-screensaver-v1.0.0.zip'));
    assert.ok(saverEntries.has('manifest'), 'Roku screensaver zip missing root manifest');
    assert.ok(saverEntries.has('source/Main.brs'), 'Roku screensaver zip missing source/Main.brs');
    const mainBrs = saverEntries.get('source/Main.brs');
    assert.ok(mainBrs && mainBrs.toString('utf8').indexOf('RunScreenSaver') !== -1, 'Missing RunScreenSaver in Roku screensaver source/Main.brs');
  });

  await test('Android TV Gradle project contains LEANBACK_LAUNCHER, DreamService, LocalRemoteServer, BillingBridge', function () {
    const androidRoot = path.join(ROOT, 'platforms', 'android-tv');
    const allAndroid = [];
    walkFiles(androidRoot, allAndroid);
    assert.ok(allAndroid.length > 0, 'Missing platforms/android-tv');

    const manifestPath = allAndroid.find(function (f) { return f.endsWith('AndroidManifest.xml'); });
    const buildGradlePath = allAndroid.find(function (f) { return f.endsWith('build.gradle.kts') && f.indexOf(path.sep + 'app' + path.sep) !== -1; });
    const dreamPath = allAndroid.find(function (f) { return f.endsWith('CozyVoxelDreamService.kt'); });
    const serverKtPath = allAndroid.find(function (f) { return f.endsWith('LocalRemoteServer.kt'); });
    const billingKtPath = allAndroid.find(function (f) { return f.endsWith('BillingBridge.kt'); });

    assert.ok(manifestPath && fs.readFileSync(manifestPath, 'utf8').indexOf('LEANBACK_LAUNCHER') !== -1, 'Missing LEANBACK_LAUNCHER');
    assert.ok(dreamPath, 'Missing CozyVoxelDreamService.kt');
    assert.ok(serverKtPath, 'Missing LocalRemoteServer.kt');
    assert.ok(billingKtPath, 'Missing BillingBridge.kt');
    assert.ok(buildGradlePath && fs.readFileSync(buildGradlePath, 'utf8').indexOf('billing-ktx:7.1.1') !== -1, 'Missing billing-ktx:7.1.1');
  });

  await test('releases/SHA256SUMS.txt matches all release files and contains zero tvOS entries', function () {
    const sumsPath = path.join(releasesDir, 'SHA256SUMS.txt');
    assert.ok(fs.existsSync(sumsPath), 'Missing releases/SHA256SUMS.txt');
    const lines = fs.readFileSync(sumsPath, 'utf8')
      .split(/\r?\n/)
      .map(function (l) { return l.trim(); })
      .filter(Boolean);
    assert.ok(lines.length > 0, 'SHA256SUMS.txt is empty');

    const listed = new Set();
    lines.forEach(function (line) {
      assert.strictEqual(/tvos/i.test(line), false, 'Unexpected tvOS entry in SHA256SUMS.txt: ' + line);
      const m = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line);
      assert.ok(m, 'Malformed SHA256SUMS.txt line: ' + line);
      const expectedHash = m[1].toLowerCase();
      const fileName = m[2].trim();
      const fullPath = path.join(releasesDir, fileName);
      assert.ok(fs.existsSync(fullPath), 'Missing file referenced in SHA256SUMS.txt: ' + fileName);
      const actualHash = sha256File(fullPath).toLowerCase();
      assert.strictEqual(actualHash, expectedHash, 'SHA-256 mismatch for ' + fileName);
      listed.add(fileName);
    });

    const releaseFiles = fs.readdirSync(releasesDir).filter(function (name) {
      return name !== 'SHA256SUMS.txt' && fs.statSync(path.join(releasesDir, name)).isFile();
    });
    releaseFiles.forEach(function (fileName) {
      assert.ok(listed.has(fileName), 'Release file missing from SHA256SUMS.txt: ' + fileName);
    });
  });

  await test('Local WOFF2 fonts (inter-latin.woff2, inter-cyrillic.woff2) exist with wOF2 magic', function () {
    const WOFF2_MAGIC = Buffer.from([0x77, 0x4f, 0x46, 0x32]);
    ['inter-latin.woff2', 'inter-cyrillic.woff2'].forEach(function (fontName) {
      const fontPath = path.join(ROOT, 'public', 'fonts', fontName);
      assert.ok(fs.existsSync(fontPath), 'Missing font: public/fonts/' + fontName);
      const buf = fs.readFileSync(fontPath);
      assert.ok(buf.length > 4, 'Font file too small: public/fonts/' + fontName);
      assert.ok(
        buf.subarray(0, 4).equals(WOFF2_MAGIC),
        'Invalid wOF2 magic for public/fonts/' + fontName
      );
    });
  });

  await test('Roku posters (540x405, 290x218) in platforms/roku/images/ match exact IHDR dimensions', function () {
    const rokuChecks = [
      { file: path.join(ROOT, 'platforms', 'roku', 'images', 'roku-poster-fhd-540x405.png'), w: 540, h: 405 },
      { file: path.join(ROOT, 'platforms', 'roku', 'images', 'roku-poster-hd-290x218.png'), w: 290, h: 218 }
    ];
    rokuChecks.forEach(function (c) {
      assert.ok(fs.existsSync(c.file), 'Missing Roku poster: ' + path.relative(ROOT, c.file));
      const dim = readPngDimensions(c.file);
      assert.strictEqual(dim.width, c.w, path.basename(c.file) + ' width mismatch');
      assert.strictEqual(dim.height, c.h, path.basename(c.file) + ' height mismatch');
    });
  });

  await test('Store PNG icons, banners, and all 6 1920x1080 screenshots match exact dimensions', function () {
    const kit = path.join(releasesDir, 'store-kit');
    const checks = [
      { file: path.join(kit, 'icons', 'icon-512x512.png'), w: 512, h: 512 },
      { file: path.join(kit, 'icons', 'icon-1024x1024.png'), w: 1024, h: 1024 },
      { file: path.join(kit, 'banners', 'android-tv-banner-320x180.png'), w: 320, h: 180 },
      { file: path.join(kit, 'banners', 'roku-poster-fhd-1080x720.png'), w: 1080, h: 720 }
    ];
    checks.forEach(function (c) {
      assert.ok(fs.existsSync(c.file), 'Missing PNG: ' + c.file);
      const dim = readPngDimensions(c.file);
      assert.strictEqual(dim.width, c.w, path.basename(c.file) + ' width mismatch');
      assert.strictEqual(dim.height, c.h, path.basename(c.file) + ' height mismatch');
    });

    const shotsDir = path.join(kit, 'screenshots');
    const shots = fs.readdirSync(shotsDir).filter(function (f) { return f.endsWith('.png'); }).sort();
    assert.strictEqual(shots.length, 6, 'Expected 6 store screenshots');
    shots.forEach(function (f) {
      const dim = readPngDimensions(path.join(shotsDir, f));
      assert.strictEqual(dim.width, 1920, f + ' width must be 1920');
      assert.strictEqual(dim.height, 1080, f + ' height must be 1080');
    });
  });

  await test('dist/web-pwa/screenshots/ contains all 6 PNGs (01- through 06-)', function () {
    const pwaShotsDir = path.join(ROOT, 'dist', 'web-pwa', 'screenshots');
    assert.ok(fs.existsSync(pwaShotsDir), 'Missing directory: dist/web-pwa/screenshots');
    const pngs = fs.readdirSync(pwaShotsDir).filter(function (f) { return f.endsWith('.png'); }).sort();
    assert.strictEqual(pngs.length, 6, 'Expected 6 PNGs in dist/web-pwa/screenshots, found ' + pngs.length);
    for (let idx = 1; idx <= 6; idx += 1) {
      const prefix = '0' + idx + '-';
      const match = pngs.find(function (f) { return f.startsWith(prefix); });
      assert.ok(match, 'Missing screenshot with prefix ' + prefix + ' in dist/web-pwa/screenshots');
      const dim = readPngDimensions(path.join(pwaShotsDir, match));
      assert.strictEqual(dim.width, 1920, match + ' width must be 1920');
      assert.strictEqual(dim.height, 1080, match + ' height must be 1080');
    }
  });

  await test('public/ matches platforms/android-tv/app/src/main/assets/public/ (SHA-256 asset-drift)', function () {
    const androidPublicDir = path.join(ROOT, 'platforms', 'android-tv', 'app', 'src', 'main', 'assets', 'public');
    assert.ok(fs.existsSync(androidPublicDir), 'Missing platforms/android-tv/app/src/main/assets/public');
    const srcFiles = listFilesRecursive(publicDir);
    const drifts = [];
    for (let i = 0; i < srcFiles.length; i += 1) {
      const rel = srcFiles[i];
      const srcPath = path.join(publicDir, rel);
      const dstPath = path.join(androidPublicDir, rel);
      if (!fs.existsSync(dstPath)) {
        drifts.push('missing in android-tv: ' + rel);
      } else if (sha256File(srcPath) !== sha256File(dstPath)) {
        drifts.push('hash mismatch: ' + rel);
      }
    }
    assert.strictEqual(drifts.length, 0, 'Asset drift detected: ' + drifts.join('; '));
  });

  for (const androidBin of [
    'CozyVoxelWorlds-tv-release-1.0.0.apk',
    'CozyVoxelWorlds-tv-playstore-1.0.0.aab'
  ]) {
    const binPath = path.join(releasesDir, androidBin);
    if (!fs.existsSync(binPath)) {
      skip('Optional Android artifact ' + androidBin + ' (> 100 KB ZIP)', 'not present locally yet (built in CI)');
      continue;
    }
    await test('Optional Android artifact ' + androidBin + ' is valid ZIP (> 100 KB)', function () {
      const stat = fs.statSync(binPath);
      assert.ok(stat.size > 100 * 1024, androidBin + ' must be > 100 KB, got ' + stat.size + ' bytes');
      const fd = fs.openSync(binPath, 'r');
      const header = Buffer.alloc(4);
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      assert.ok(header.equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])), androidBin + ' missing ZIP magic PK\\x03\\x04');
    });
  }

  // -------------------------------------------------------------------------
  // Final Summary
  // -------------------------------------------------------------------------
  console.log('\n==============================================================');
  console.log('SUMMARY: ' + state.passed + ' passed, ' + state.failed + ' failed, ' + state.skipped + ' skipped');
  if (state.failed > 0) {
    console.log('\nFailures:');
    state.failures.forEach(function (f) {
      console.log('  - [' + f.suite + '] ' + f.name + ': ' + f.message);
    });
    console.log('==============================================================\n');
    process.exit(1);
  }
  console.log('All QA & Security checks PASSED!');
  console.log('==============================================================\n');
}

main().catch(function (err) {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
