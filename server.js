'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const CozyShared = require('./public/shared.js');
const CozyBilling = require('./public/billing.js');

const MAX_BODY_BYTES = 16384;
const CHALLENGE_TTL_MS = 300000;
const SSE_KEEPALIVE_MS = 15000;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon'
});

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:;"
});

function detectLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  const names = Object.keys(nets);
  for (let i = 0; i < names.length; i += 1) {
    const entries = nets[names[i]] || [];
    for (let j = 0; j < entries.length; j += 1) {
      const info = entries[j];
      if (!info || info.family !== 'IPv4' || info.internal) continue;
      candidates.push(info.address);
    }
  }
  const preferred = candidates.find(function (ip) {
    return ip.startsWith('192.168.') || ip.startsWith('10.');
  });
  return preferred || candidates[0] || '127.0.0.1';
}

function stripDangerousKeys(value, depth) {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(function (item) {
      return stripDangerousKeys(item, depth + 1);
    });
  }
  const clean = {};
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (DANGEROUS_KEYS.has(k)) continue;
    clean[k] = stripDangerousKeys(value[k], depth + 1);
  }
  return clean;
}

function applySecurityHeaders(res, extra) {
  const keys = Object.keys(SECURITY_HEADERS);
  for (let i = 0; i < keys.length; i += 1) {
    res.setHeader(keys[i], SECURITY_HEADERS[keys[i]]);
  }
  if (extra) {
    const extraKeys = Object.keys(extra);
    for (let i = 0; i < extraKeys.length; i += 1) {
      res.setHeader(extraKeys[i], extra[extraKeys[i]]);
    }
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  applySecurityHeaders(res, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.writeHead(statusCode);
  res.end(body);
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    let totalBytes = 0;
    const chunks = [];
    let finished = false;

    req.on('data', function (chunk) {
      if (finished) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        finished = true;
        req.destroy();
        const err = new Error('PAYLOAD_TOO_LARGE');
        err.code = 'PAYLOAD_TOO_LARGE';
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', function () {
      if (finished) return;
      finished = true;
      if (totalBytes === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('INVALID_JSON');
          err.code = 'INVALID_JSON';
          reject(err);
          return;
        }
        resolve(stripDangerousKeys(parsed, 0));
      } catch (_parseErr) {
        const err = new Error('INVALID_JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });

    req.on('error', function () {
      if (finished) return;
      finished = true;
      const err = new Error('INVALID_JSON');
      err.code = 'INVALID_JSON';
      reject(err);
    });
  });
}

function createCozyServer(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const requestedPort = typeof opts.port === 'number' && Number.isFinite(opts.port) ? opts.port : 3838;
  const resolvedPublicDir = path.resolve(opts.publicDir || path.join(__dirname, 'public'));
  const resolvedDataDir = path.resolve(opts.dataDir || path.join(__dirname, 'data'));
  const stateFilePath = path.join(resolvedDataDir, 'state.json');
  const validSkuIds = new Set(Object.values(CozyShared.SKU_IDS));

  const challenges = new Map();
  const sseClients = new Set();
  let keepAliveTimer = null;
  let boundPort = requestedPort;
  const lanIp = detectLanIp();

  function loadInitialState() {
    try {
      if (!fs.existsSync(stateFilePath)) {
        return CozyShared.createDefaultState();
      }
      const raw = fs.readFileSync(stateFilePath, 'utf8');
      const parsed = stripDangerousKeys(JSON.parse(raw), 0);
      const base = CozyShared.createDefaultState();
      const merged = Object.assign({}, base, parsed);
      merged.sounds = Object.assign({}, base.sounds, parsed.sounds || {});
      return merged;
    } catch (_err) {
      return CozyShared.createDefaultState();
    }
  }

  let state = loadInitialState();

  function persistState() {
    try {
      fs.mkdirSync(resolvedDataDir, { recursive: true });
      const tmpPath = stateFilePath + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmpPath, stateFilePath);
    } catch (_err) {
      // Ignore write failures in read-only environments
    }
  }

  function broadcastState() {
    if (sseClients.size === 0) return;
    const frame = 'event: state\ndata: ' + JSON.stringify(state) + '\n\n';
    sseClients.forEach(function (clientRes) {
      try {
        clientRes.write(frame);
      } catch (_err) {
        sseClients.delete(clientRes);
      }
    });
  }

  function pruneExpiredDemo(now) {
    if (state.demoWorldId && state.demoEndsAt && now >= state.demoEndsAt) {
      state = Object.assign({}, state, {
        demoWorldId: null,
        demoEndsAt: null,
        sounds: CozyShared.getDefaultSoundsForWorld(state.worldId),
        updatedAt: now
      });
      persistState();
      broadcastState();
    }
  }

  function pruneExpiredChallenges(now) {
    challenges.forEach(function (entry, id) {
      if (!entry || now >= entry.expiresAt) {
        challenges.delete(id);
      }
    });
  }

  function getRemoteUrl() {
    return 'http://' + lanIp + ':' + boundPort + '/remote';
  }

  function handleStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
      return;
    }

    let decoded = '';
    try {
      decoded = decodeURIComponent(pathname);
    } catch (_err) {
      sendJson(res, 400, { ok: false, error: 'BAD_REQUEST' });
      return;
    }

    if (decoded.indexOf('\0') !== -1) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN' });
      return;
    }

    let relPath = decoded;
    if (relPath === '/' || relPath === '') {
      relPath = '/index.html';
    } else if (relPath === '/remote' || relPath === '/remote/') {
      relPath = '/remote.html';
    } else if (relPath === '/about' || relPath === '/about/') {
      relPath = '/about.html';
    } else if (relPath === '/install' || relPath === '/install/') {
      relPath = '/install.html';
    }

    // Strip leading slashes so path.resolve stays anchored under publicDir
    const normalizedRel = relPath.replace(/^[/\\]+/, '');
    let baseDir = resolvedPublicDir;
    let relUnderBase = normalizedRel;

    if (normalizedRel.startsWith('screenshots/') || normalizedRel.startsWith('screenshots\\')) {
      baseDir = path.resolve(__dirname, 'releases', 'store-kit', 'screenshots');
      relUnderBase = normalizedRel.slice('screenshots/'.length);
    }

    const resolvedTarget = path.resolve(baseDir, relUnderBase);
    const prefix = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;

    if (resolvedTarget !== baseDir && !resolvedTarget.startsWith(prefix)) {
      sendJson(res, 403, { ok: false, error: 'FORBIDDEN' });
      return;
    }

    fs.stat(resolvedTarget, function (statErr, stats) {
      if (statErr || !stats.isFile()) {
        sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
        return;
      }
      const ext = path.extname(resolvedTarget).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      applySecurityHeaders(res, {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
      });

      if (req.method === 'HEAD') {
        res.writeHead(200);
        res.end();
        return;
      }

      res.writeHead(200);
      const stream = fs.createReadStream(resolvedTarget);
      stream.on('error', function () {
        if (!res.headersSent) {
          sendJson(res, 500, { ok: false, error: 'READ_ERROR' });
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    });
  }

  function handleSse(req, res) {
    pruneExpiredDemo(Date.now());
    applySecurityHeaders(res, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.writeHead(200);
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    sseClients.add(res);
    res.write('event: state\ndata: ' + JSON.stringify(state) + '\n\n');

    req.on('close', function () {
      sseClients.delete(res);
    });
    req.on('error', function () {
      sseClients.delete(res);
    });
  }

  async function handleApi(req, res, pathname) {
    const method = req.method;

    if (method === 'GET' && pathname === '/api/info') {
      sendJson(res, 200, {
        ok: true,
        app: CozyShared.APP_META.name,
        appId: CozyShared.APP_META.appId,
        version: CozyShared.APP_META.version,
        port: boundPort,
        lanIp: lanIp,
        remoteUrl: getRemoteUrl()
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/state') {
      pruneExpiredDemo(Date.now());
      sendJson(res, 200, { ok: true, state: state });
      return;
    }

    if (method === 'GET' && pathname === '/api/events') {
      handleSse(req, res);
      return;
    }

    if (method === 'POST' && pathname === '/api/state') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        if (err.code === 'PAYLOAD_TOO_LARGE') {
          sendJson(res, 413, { ok: false, error: 'PAYLOAD_TOO_LARGE' });
          return;
        }
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return;
      }

      const result = CozyShared.applyStatePatch(state, body, { now: Date.now() });
      if (!result.ok) {
        const errPayload = {
          ok: false,
          error: result.error,
          state: result.state
        };
        if (result.gatedFeature) errPayload.gatedFeature = result.gatedFeature;
        if (result.targetWorldId) errPayload.targetWorldId = result.targetWorldId;
        sendJson(res, result.status || 400, errPayload);
        return;
      }

      state = result.state;
      persistState();
      broadcastState();
      sendJson(res, 200, { ok: true, state: state });
      return;
    }

    if (method === 'POST' && pathname === '/api/billing/challenge') {
      const now = Date.now();
      pruneExpiredChallenges(now);
      const challenge = CozyBilling.createParentalChallenge();
      const challengeId = 'pg_' + crypto.randomBytes(8).toString('hex');
      challenges.set(challengeId, {
        answer: challenge.answer,
        expiresAt: now + CHALLENGE_TTL_MS
      });
      sendJson(res, 200, {
        ok: true,
        challengeId: challengeId,
        question: challenge.question,
        options: challenge.options
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/billing/unlock') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        if (err.code === 'PAYLOAD_TOO_LARGE') {
          sendJson(res, 413, { ok: false, error: 'PAYLOAD_TOO_LARGE' });
          return;
        }
        sendJson(res, 400, { ok: false, error: 'INVALID_JSON' });
        return;
      }

      const skuId = typeof body.skuId === 'string' ? body.skuId : '';
      if (!validSkuIds.has(skuId)) {
        sendJson(res, 400, { ok: false, error: 'INVALID_SKU' });
        return;
      }

      const hasNativeReceipt =
        typeof body.platformReceipt === 'string' && body.platformReceipt.trim().length > 0;

      if (!hasNativeReceipt) {
        const now = Date.now();
        pruneExpiredChallenges(now);
        const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
        const stored = challengeId ? challenges.get(challengeId) : null;
        if (challengeId) {
          challenges.delete(challengeId);
        }
        const parsedAnswer = Number(body.answer);
        if (
          !stored ||
          now >= stored.expiresAt ||
          !Number.isFinite(parsedAnswer) ||
          Math.round(parsedAnswer) !== Math.round(stored.answer)
        ) {
          sendJson(res, 403, { ok: false, error: 'PARENTAL_GATE_FAILED' });
          return;
        }
      }

      state = Object.assign({}, state, {
        isPro: true,
        planId: skuId,
        demoWorldId: null,
        demoEndsAt: null,
        updatedAt: Date.now()
      });
      persistState();
      broadcastState();
      sendJson(res, 200, { ok: true, state: state });
      return;
    }

    if (method === 'POST' && pathname === '/api/billing/reset') {
      const currentWorld = CozyShared.getWorldById(state.worldId);
      const nextWorldId = currentWorld && currentWorld.free ? state.worldId : 'campfire-village';
      const nextTimeOfDay = state.timeOfDay === 'auto' ? 'night' : state.timeOfDay;
      state = Object.assign({}, state, {
        isPro: false,
        planId: 'free',
        worldId: nextWorldId,
        timeOfDay: nextTimeOfDay,
        sequencerMinutes: 0,
        demoWorldId: null,
        demoEndsAt: null,
        sounds: CozyShared.getDefaultSoundsForWorld(nextWorldId),
        updatedAt: Date.now()
      });
      persistState();
      broadcastState();
      sendJson(res, 200, { ok: true, state: state });
      return;
    }

    if (method === 'POST' && pathname === '/api/billing/restore') {
      sendJson(res, 200, {
        ok: true,
        restored: Boolean(state.isPro),
        state: state
      });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
  }

  const server = http.createServer(function (req, res) {
    const rawUrl = req.url || '/';
    const qIndex = rawUrl.indexOf('?');
    const pathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);

    if (pathname.startsWith('/api/')) {
      handleApi(req, res, pathname).catch(function () {
        if (!res.headersSent) {
          sendJson(res, 500, { ok: false, error: 'INTERNAL_ERROR' });
        }
      });
      return;
    }

    handleStatic(req, res, pathname);
  });

  function start() {
    return new Promise(function (resolve, reject) {
      function onError(err) {
        reject(err);
      }
      server.once('error', onError);
      server.listen(requestedPort, '0.0.0.0', function () {
        server.removeListener('error', onError);
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          boundPort = addr.port;
        }
        keepAliveTimer = setInterval(function () {
          sseClients.forEach(function (clientRes) {
            try {
              clientRes.write(': keep-alive\n\n');
            } catch (_err) {
              sseClients.delete(clientRes);
            }
          });
        }, SSE_KEEPALIVE_MS);
        if (typeof keepAliveTimer.unref === 'function') {
          keepAliveTimer.unref();
        }
        resolve({
          port: boundPort,
          lanIp: lanIp,
          remoteUrl: getRemoteUrl()
        });
      });
    });
  }

  function stop() {
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
    sseClients.forEach(function (clientRes) {
      try {
        clientRes.end();
      } catch (_err) {
        // Ignore already-closed sockets
      }
    });
    sseClients.clear();
    return new Promise(function (resolve) {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(function () {
        resolve();
      });
    });
  }

  return {
    start: start,
    stop: stop,
    getPort: function () { return boundPort; },
    getLanIp: function () { return lanIp; },
    getRemoteUrl: getRemoteUrl,
    server: server
  };
}

module.exports = {
  createCozyServer: createCozyServer
};

if (require.main === module) {
  const port = Number(process.env.PORT) || CozyShared.APP_META.defaultPort || 3838;
  const instance = createCozyServer({ port: port });
  instance.start().then(function (info) {
    console.log('');
    console.log('  Cozy Voxel Worlds TV v' + CozyShared.APP_META.version);
    console.log('  TV Display   : http://localhost:' + info.port + '/');
    console.log('  Phone Remote : ' + info.remoteUrl);
    console.log('');
  }).catch(function (err) {
    console.error('Failed to start server:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
