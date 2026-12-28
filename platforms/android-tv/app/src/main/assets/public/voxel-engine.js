/**
 * Cozy Voxel Worlds TV — Procedural Isometric 2:1 Voxel & Pixel Diorama Engine
 * 100% original cozy voxel art style. Zero external dependencies, zero images,
 * zero ads, zero third-party trademarks.
 *
 * Two-layer rendering architecture for locked 60fps on Smart TVs:
 *   1. Pre-baked static diorama offscreen canvas cached by world + timeOfDay + size.
 *   2. 60fps dynamic atmospheric & animated voxel entity pass + OLED pixel orbit.
 */
(function (root) {
  'use strict';

  var WORLD_IDS = [
    'campfire-village',
    'floating-waterfall',
    'sakura-garden',
    'night-rain-train',
    'coral-reef',
    'mountain-cabin',
    'cyber-lofi-room',
    'space-station',
    'lighthouse-cove',
    'desert-oasis',
    'autumn-windmill',
    'crystal-cavern',
    'cloud-observatory',
    'greenhouse-rain'
  ];

  // ---------------------------------------------------------------------------
  // Utilities: PRNG, color manipulation, time-of-day tinting
  // ---------------------------------------------------------------------------
  function createRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hexToRgb(hex) {
    var c = (hex || '#888888').replace('#', '');
    if (c.length === 3) {
      c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    }
    var n = parseInt(c, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    var rr = clamp(Math.round(r), 0, 255).toString(16).padStart(2, '0');
    var gg = clamp(Math.round(g), 0, 255).toString(16).padStart(2, '0');
    var bb = clamp(Math.round(b), 0, 255).toString(16).padStart(2, '0');
    return '#' + rr + gg + bb;
  }

  function mixRgb(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t
    };
  }

  function shadeHex(hex, factor) {
    var c = hexToRgb(hex);
    return rgbToHex(c.r * factor, c.g * factor, c.b * factor);
  }

  function rgba(hex, alpha) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function resolveTimeOfDay(timeOfDay) {
    if (timeOfDay === 'morning' || timeOfDay === 'day' || timeOfDay === 'sunset' || timeOfDay === 'night') {
      return timeOfDay;
    }
    var hr = new Date().getHours();
    if (hr >= 6 && hr < 10) return 'morning';
    if (hr >= 10 && hr < 17) return 'day';
    if (hr >= 17 && hr < 20) return 'sunset';
    return 'night';
  }

  var TIME_TINTS = {
    morning: { mul: [1.04, 0.98, 0.94], lift: [26, 18, 12], liftAmt: 0.14 },
    day: { mul: [1.04, 1.03, 1.0], lift: [12, 16, 20], liftAmt: 0.05 },
    sunset: { mul: [1.06, 0.78, 0.66], lift: [48, 18, 36], liftAmt: 0.2 },
    night: { mul: [0.56, 0.62, 0.8], lift: [12, 18, 42], liftAmt: 0.26 }
  };

  function applyTimeTint(hex, timeOfDay, emissive) {
    if (emissive) return hex;
    var tod = resolveTimeOfDay(timeOfDay);
    var t = TIME_TINTS[tod] || TIME_TINTS.night;
    var c = hexToRgb(hex);
    var r = c.r * t.mul[0] * (1 - t.liftAmt) + t.lift[0] * t.liftAmt;
    var g = c.g * t.mul[1] * (1 - t.liftAmt) + t.lift[1] * t.liftAmt;
    var b = c.b * t.mul[2] * (1 - t.liftAmt) + t.lift[2] * t.liftAmt;
    return rgbToHex(r, g, b);
  }

  // ---------------------------------------------------------------------------
  // Isometric 2:1 Projection & Voxel Primitive Drawing
  // ---------------------------------------------------------------------------
  function computeMetrics(w, h, scaleMul) {
    var base = Math.min(w / 24, h / 16.5) * (scaleMul || 1);
    var tw = base * 0.96; // half-width of isometric tile
    var th = tw * 0.5;    // true 2:1 isometric half-height
    var vh = tw * 0.62;   // vertical voxel unit
    return {
      w: w,
      h: h,
      tw: tw,
      th: th,
      vh: vh,
      ox: w * 0.5,
      oy: h * 0.56
    };
  }

  function isoProject(m, x, y, z) {
    return {
      x: m.ox + (x - y) * m.tw,
      y: m.oy + (x + y) * m.th - z * m.vh
    };
  }

  /**
   * Draws a shaded 2:1 isometric voxel box at (x, y, z) with size (sx, sy, sz).
   */
  function drawVoxel(ctx, m, x, y, z, color, opts) {
    opts = opts || {};
    var sx = opts.sx != null ? opts.sx : 1;
    var sy = opts.sy != null ? opts.sy : 1;
    var sz = opts.sz != null ? opts.sz : 1;
    var alpha = opts.alpha != null ? opts.alpha : 1;
    var emissive = !!opts.emissive;
    var tod = opts.timeOfDay || 'night';

    var baseHex = opts.rawColor ? color : applyTimeTint(color, tod, emissive);
    var topHex = opts.topColor
      ? (opts.rawColor ? opts.topColor : applyTimeTint(opts.topColor, tod, emissive))
      : shadeHex(baseHex, emissive ? 1.18 : 1.16);
    var leftHex = opts.leftColor
      ? (opts.rawColor ? opts.leftColor : applyTimeTint(opts.leftColor, tod, emissive))
      : shadeHex(baseHex, emissive ? 1.0 : 0.88);
    var rightHex = opts.rightColor
      ? (opts.rawColor ? opts.rightColor : applyTimeTint(opts.rightColor, tod, emissive))
      : shadeHex(baseHex, emissive ? 0.88 : 0.66);

    var p000 = isoProject(m, x, y, z);
    var p100 = isoProject(m, x + sx, y, z);
    var p010 = isoProject(m, x, y + sy, z);
    var p110 = isoProject(m, x + sx, y + sy, z);

    var p001 = isoProject(m, x, y, z + sz);
    var p101 = isoProject(m, x + sx, y, z + sz);
    var p011 = isoProject(m, x, y + sy, z + sz);
    var p111 = isoProject(m, x + sx, y + sy, z + sz);

    ctx.save();
    if (alpha < 1) ctx.globalAlpha *= alpha;

    // Left face (y + sy side, visible facing front-left)
    if (!opts.topOnly) {
      ctx.beginPath();
      ctx.moveTo(p011.x, p011.y);
      ctx.lineTo(p111.x, p111.y);
      ctx.lineTo(p110.x, p110.y);
      ctx.lineTo(p010.x, p010.y);
      ctx.closePath();
      ctx.fillStyle = leftHex;
      ctx.fill();

      // Right face (x + sx side, visible facing front-right)
      ctx.beginPath();
      ctx.moveTo(p101.x, p101.y);
      ctx.lineTo(p111.x, p111.y);
      ctx.lineTo(p110.x, p110.y);
      ctx.lineTo(p100.x, p100.y);
      ctx.closePath();
      ctx.fillStyle = rightHex;
      ctx.fill();
    }

    // Top face (brightest)
    ctx.beginPath();
    ctx.moveTo(p001.x, p001.y);
    ctx.lineTo(p101.x, p101.y);
    ctx.lineTo(p111.x, p111.y);
    ctx.lineTo(p011.x, p011.y);
    ctx.closePath();
    ctx.fillStyle = topHex;
    ctx.fill();

    // Subtle crisp bevel edge highlight
    if (!opts.noOutline && m.tw >= 5) {
      ctx.lineWidth = Math.max(0.6, Math.min(1.25, m.tw * 0.04));
      ctx.strokeStyle = emissive ? 'rgba(255,248,220,0.42)' : 'rgba(255,255,255,0.11)';
      ctx.beginPath();
      ctx.moveTo(p011.x, p011.y);
      ctx.lineTo(p111.x, p111.y);
      ctx.lineTo(p101.x, p101.y);
      ctx.stroke();

      ctx.strokeStyle = emissive ? 'rgba(255,220,150,0.22)' : 'rgba(0,0,0,0.14)';
      ctx.beginPath();
      ctx.moveTo(p111.x, p111.y);
      ctx.lineTo(p110.x, p110.y);
      ctx.stroke();
    }

    // Optional soft emissive halo
    if (opts.glow && alpha > 0.2) {
      var cx = (p001.x + p110.x) * 0.5;
      var cy = (p001.y + p110.y) * 0.5;
      var gr = (opts.glowRadius || 2.1) * m.tw * Math.max(sx, sy, sz, 0.7);
      var grad = ctx.createRadialGradient(cx, cy, gr * 0.05, cx, cy, gr);
      var gc = opts.glowColor || baseHex;
      var ga = opts.glowAlpha != null ? opts.glowAlpha : (tod === 'night' ? 0.55 : tod === 'sunset' ? 0.36 : 0.16);
      grad.addColorStop(0, rgba(gc, ga));
      grad.addColorStop(0.5, rgba(gc, ga * 0.35));
      grad.addColorStop(1, rgba(gc, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  var glowSpriteCache = new Map();
  var MAX_GLOW_SPRITES = 24;

  function getGlowSprite(color) {
    var key = String(color || '#ffffff').toLowerCase();
    if (glowSpriteCache.has(key)) {
      return glowSpriteCache.get(key);
    }
    var size = 64;
    var off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    var gctx = off.getContext('2d');
    var half = size * 0.5;
    var g = gctx.createRadialGradient(half, half, half * 0.04, half, half, half);
    g.addColorStop(0, rgba(color, 1));
    g.addColorStop(0.42, rgba(color, 0.38));
    g.addColorStop(1, rgba(color, 0));
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, size, size);

    if (glowSpriteCache.size >= MAX_GLOW_SPRITES) {
      var oldestKey = glowSpriteCache.keys().next().value;
      var oldSprite = glowSpriteCache.get(oldestKey);
      glowSpriteCache.delete(oldestKey);
      if (oldSprite) {
        oldSprite.width = 0;
        oldSprite.height = 0;
      }
    }
    glowSpriteCache.set(key, off);
    return off;
  }

  function drawGlowOrb(ctx, x, y, radius, color, alpha) {
    if (radius <= 0.5 || alpha <= 0.01) return;
    if (typeof document !== 'undefined' && document.createElement) {
      var sprite = getGlowSprite(color);
      var prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * clamp(alpha, 0, 1);
      ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = prevAlpha;
      return;
    }
    var g = ctx.createRadialGradient(x, y, radius * 0.04, x, y, radius);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.42, rgba(color, alpha * 0.38));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Collector for depth-sorted isometric voxels.
   */
  function createSceneBuilder(timeOfDay) {
    var list = [];
    var order = 0;
    return {
      tod: timeOfDay,
      add: function (x, y, z, color, opts) {
        opts = opts || {};
        var sx = opts.sx != null ? opts.sx : 1;
        var sy = opts.sy != null ? opts.sy : 1;
        var sz = opts.sz != null ? opts.sz : 1;
        var depth = (x + sx * 0.5) + (y + sy * 0.5) + (opts.bias || 0);
        list.push({
          x: x,
          y: y,
          z: z,
          sx: sx,
          sy: sy,
          sz: sz,
          color: color,
          opts: opts,
          depth: depth,
          zKey: z + sz * 0.25,
          order: order++
        });
      },
      slab: function (x0, y0, x1, y1, z, h, color, opts) {
        this.add(x0, y0, z, color, Object.assign({ sx: x1 - x0, sy: y1 - y0, sz: h }, opts || {}));
      },
      column: function (x, y, z0, z1, w, color, opts) {
        var d = (1 - w) * 0.5;
        this.add(x + d, y + d, z0, color, Object.assign({ sx: w, sy: w, sz: z1 - z0 }, opts || {}));
      },
      pine: function (x, y, z, height, leafPalette, trunkColor) {
        var tc = trunkColor || '#5e3f2d';
        var h = height || 3;
        this.column(x, y, z, z + 1.0, 0.34, tc);
        for (var i = 0; i < h; i++) {
          var size = Math.max(0.55, 1.55 - i * 0.34);
          var off = (1 - size) * 0.5;
          var col = leafPalette[i % leafPalette.length];
          this.add(x + off, y + off, z + 0.9 + i * 0.72, col, { sx: size, sy: size, sz: 0.78 });
        }
        this.add(x + 0.25, y + 0.25, z + 0.9 + h * 0.72, leafPalette[0], { sx: 0.5, sy: 0.5, sz: 0.5 });
      },
      roundTree: function (x, y, z, leafPalette, trunkColor, scale) {
        var sc = scale || 1;
        this.column(x, y, z, z + 1.2 * sc, 0.32 * sc, trunkColor || '#664331');
        var cz = z + 1.1 * sc;
        this.add(x - 0.35 * sc, y - 0.35 * sc, cz, leafPalette[2] || leafPalette[0], { sx: 1.7 * sc, sy: 1.7 * sc, sz: 0.85 * sc });
        this.add(x - 0.18 * sc, y - 0.18 * sc, cz + 0.72 * sc, leafPalette[1] || leafPalette[0], { sx: 1.36 * sc, sy: 1.36 * sc, sz: 0.78 * sc });
        this.add(x + 0.08 * sc, y + 0.08 * sc, cz + 1.35 * sc, leafPalette[0], { sx: 0.84 * sc, sy: 0.84 * sc, sz: 0.55 * sc });
      },
      lantern: function (x, y, z, postColor, lightColor, height) {
        var h = height || 1.25;
        this.column(x, y, z, z + h, 0.16, postColor || '#3c3b42');
        this.add(x + 0.34, y + 0.34, z + h, lightColor || '#ffcb6b', {
          sx: 0.32, sy: 0.32, sz: 0.36, emissive: true, glow: true, glowRadius: 2.6, glowColor: lightColor || '#ffb74d'
        });
        this.add(x + 0.24, y + 0.24, z + h + 0.36, postColor || '#3c3b42', { sx: 0.52, sy: 0.52, sz: 0.14 });
      },
      flush: function (ctx, m) {
        list.sort(function (a, b) {
          if (Math.abs(a.depth - b.depth) > 0.001) return a.depth - b.depth;
          if (Math.abs(a.zKey - b.zKey) > 0.001) return a.zKey - b.zKey;
          return a.order - b.order;
        });
        for (var i = 0; i < list.length; i++) {
          var v = list[i];
          var o = Object.assign({}, v.opts, { timeOfDay: timeOfDay });
          drawVoxel(ctx, m, v.x, v.y, v.z, v.color, o);
        }
      },
      items: list
    };
  }

  // Helper to build a cozy voxel island slab with layered earth & grass
  function buildIslandBase(sb, r, topColor, topAlt, edgeDirt, deepStone, rng, depth) {
    var d = depth || 1.6;
    for (var x = -r; x <= r; x++) {
      for (var y = -r; y <= r; y++) {
        var dist = Math.max(Math.abs(x), Math.abs(y));
        var cornerTrim = Math.abs(x) + Math.abs(y) > r * 1.72;
        if (cornerTrim) continue;
        var stoneH = d * (0.65 + (1 - dist / (r + 1)) * 0.45 + rng() * 0.18);
        sb.add(x, y, -stoneH, deepStone, { sz: stoneH * 0.55 });
        sb.add(x, y, -stoneH * 0.45, edgeDirt, { sz: stoneH * 0.45 });
        var tc = (x + y) % 2 === 0 ? topColor : topAlt;
        sb.add(x, y, 0, tc, { sz: 0.35 });
      }
    }
  }

  function buildCottage(sb, x, y, z, w, d, wallCol, roofCol, trimCol, windowCol) {
    // Foundation
    sb.add(x - 0.08, y - 0.08, z, '#737079', { sx: w + 0.16, sy: d + 0.16, sz: 0.35 });
    // Walls
    sb.add(x, y, z + 0.35, wallCol, { sx: w, sy: d, sz: 1.55 });
    // Corner timber beams
    var corners = [[0, 0], [w - 0.18, 0], [0, d - 0.18], [w - 0.18, d - 0.18]];
    for (var c = 0; c < corners.length; c++) {
      sb.add(x + corners[c][0], y + corners[c][1], z + 0.35, trimCol, { sx: 0.18, sy: 0.18, sz: 1.6 });
    }
    // Glowing windows on both visible faces
    sb.add(x + 0.42, y + d - 0.02, z + 0.88, windowCol, {
      sx: 0.52, sy: 0.12, sz: 0.52, emissive: true, glow: true, glowRadius: 2.3, glowColor: '#ffbe63'
    });
    if (w > 2.2) {
      sb.add(x + w - 0.92, y + d - 0.02, z + 0.88, windowCol, {
        sx: 0.48, sy: 0.12, sz: 0.48, emissive: true, glow: true, glowRadius: 2.1, glowColor: '#ffbe63'
      });
    }
    sb.add(x + w - 0.02, y + 0.48, z + 0.88, windowCol, {
      sx: 0.12, sy: 0.52, sz: 0.52, emissive: true, glow: true, glowRadius: 2.3, glowColor: '#ffbe63'
    });
    // Door
    sb.add(x + w * 0.42, y + d - 0.02, z + 0.35, trimCol, { sx: 0.48, sy: 0.12, sz: 0.9 });
    // Pitched stepped voxel roof
    var tiers = 4;
    for (var i = 0; i < tiers; i++) {
      var inset = i * 0.26;
      var rz = z + 1.85 + i * 0.34;
      sb.add(x - 0.24 + inset * 0.25, y - 0.24 + inset, rz, i % 2 === 0 ? roofCol : shadeHex(roofCol, 0.9), {
        sx: w + 0.48 - inset * 0.5,
        sy: Math.max(0.55, d + 0.48 - inset * 2),
        sz: 0.38
      });
    }
    // Chimney
    sb.add(x + 0.35, y + 0.35, z + 2.4, '#6d6973', { sx: 0.45, sy: 0.45, sz: 1.05 });
  }

  // ---------------------------------------------------------------------------
  // 14 Distinct World Builders (Static Pre-Baked Geometry)
  // ---------------------------------------------------------------------------
  var WORLD_CONFIGS = {
    'campfire-village': { scale: 0.95, oyFactor: 0.59, shadowColor: '#0c1614' },
    'floating-waterfall': { scale: 0.92, oyFactor: 0.49, shadowColor: '#0c2030' },
    'sakura-garden': { scale: 0.95, oyFactor: 0.58, shadowColor: '#1d1424' },
    'night-rain-train': { scale: 0.88, oyFactor: 0.61, shadowColor: '#0b1020' },
    'coral-reef': { scale: 0.95, oyFactor: 0.6, shadowColor: '#031a28' },
    'mountain-cabin': { scale: 0.95, oyFactor: 0.59, shadowColor: '#0b1526' },
    'cyber-lofi-room': { scale: 1.02, oyFactor: 0.62, shadowColor: '#110d20' },
    'space-station': { scale: 0.9, oyFactor: 0.54, shadowColor: '#070a18' },
    'lighthouse-cove': { scale: 0.9, oyFactor: 0.61, shadowColor: '#061426' },
    'desert-oasis': { scale: 0.95, oyFactor: 0.59, shadowColor: '#22140c' },
    'autumn-windmill': { scale: 0.92, oyFactor: 0.6, shadowColor: '#20140e' },
    'crystal-cavern': { scale: 0.94, oyFactor: 0.6, shadowColor: '#08061a' },
    'cloud-observatory': { scale: 0.92, oyFactor: 0.57, shadowColor: '#1a1e38' },
    'greenhouse-rain': { scale: 0.98, oyFactor: 0.62, shadowColor: '#0c1816' }
  };

  function buildWorld(worldId, sb) {
    var rng = createRng(hashString(worldId));
    var i, x, y;

    switch (worldId) {
      case 'campfire-village': {
        buildIslandBase(sb, 4, '#5a8f54', '#4f824a', '#7c5a40', '#51505a', rng, 1.8);
        // Stone clearing path
        var pathCoords = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [2, 1], [3, 1], [-2, 1]];
        for (i = 0; i < pathCoords.length; i++) {
          sb.add(pathCoords[i][0] + 0.08, pathCoords[i][1] + 0.08, 0.34, i % 2 ? '#8f8b85' : '#9c968e', { sx: 0.84, sy: 0.84, sz: 0.1 });
        }
        // Central stone campfire ring
        var ring = [[0.2, 0.2], [0.55, 0.2], [0.85, 0.35], [0.85, 0.72], [0.55, 0.9], [0.2, 0.9], [-0.05, 0.65], [-0.05, 0.35]];
        for (i = 0; i < ring.length; i++) {
          sb.add(ring[i][0], ring[i][1], 0.42, '#69666d', { sx: 0.26, sy: 0.26, sz: 0.2 });
        }
        // Crossed firewood logs
        sb.add(0.28, 0.48, 0.46, '#5c3824', { sx: 0.65, sy: 0.18, sz: 0.16 });
        sb.add(0.46, 0.28, 0.56, '#4f2f1e', { sx: 0.18, sy: 0.65, sz: 0.16 });
        // Cozy campfire ember bed
        sb.add(0.32, 0.34, 0.48, '#ff7d30', { sx: 0.48, sy: 0.48, sz: 0.22, emissive: true, glow: true, glowRadius: 3.4, glowColor: '#ff963c' });
        // Two cottages
        buildCottage(sb, -3.5, -3.2, 0.35, 2.5, 2.2, '#e2cfaf', '#c15d44', '#6d4732', '#ffd27a');
        buildCottage(sb, 1.4, -3.3, 0.35, 2.3, 2.0, '#d8c5a8', '#b1533e', '#5d3b29', '#ffca6b');
        // Small footbridge on front-right brook
        sb.add(2.0, 2.2, 0.12, '#3a86a8', { sx: 2.0, sy: 2.2, sz: 0.25, rawColor: false });
        sb.add(1.85, 2.8, 0.36, '#8b5e3c', { sx: 2.3, sy: 0.9, sz: 0.14 });
        sb.add(1.85, 2.75, 0.5, '#6e472b', { sx: 2.3, sy: 0.12, sz: 0.26 });
        sb.add(1.85, 3.63, 0.5, '#6e472b', { sx: 2.3, sy: 0.12, sz: 0.26 });
        // Benches & woodpile
        sb.add(-0.6, 1.6, 0.38, '#7d5436', { sx: 1.1, sy: 0.34, sz: 0.22 });
        sb.add(-2.4, 2.2, 0.35, '#6e462a', { sx: 0.95, sy: 0.45, sz: 0.38 });
        // Pine trees
        var pines = [[-3.7, 0.8, 3], [-3.4, 2.4, 2], [3.5, -0.4, 3], [-0.4, -3.5, 2], [3.6, 1.2, 2]];
        for (i = 0; i < pines.length; i++) {
          sb.pine(pines[i][0], pines[i][1], 0.35, pines[i][2], ['#3a6e4c', '#2f5e41', '#457e58']);
        }
        sb.lantern(-1.2, 0.6, 0.35, '#3e3d44', '#ffca6b', 1.15);
        sb.lantern(1.4, 2.0, 0.35, '#3e3d44', '#ffca6b', 1.05);
        break;
      }

      case 'floating-waterfall': {
        // Tapered rocky floating underside
        for (var layer = 0; layer < 5; layer++) {
          var rad = Math.max(1, 4 - Math.floor(layer * 0.72));
          for (x = -rad; x <= rad; x++) {
            for (y = -rad; y <= rad; y++) {
              if (Math.abs(x) + Math.abs(y) > rad * 1.55) continue;
              if (rng() < 0.08 && layer > 1) continue;
              var col = layer < 2 ? '#6e5c52' : layer < 4 ? '#565966' : '#404554';
              sb.add(x, y, -layer * 0.85 - 0.65, col, { sz: 0.88 });
            }
          }
        }
        // Top lush meadow + upper cliff terrace
        for (x = -4; x <= 4; x++) {
          for (y = -4; y <= 4; y++) {
            if (Math.abs(x) + Math.abs(y) > 6.6) continue;
            var isRiver = (x >= -1 && x <= 0 && y >= -1) || (x >= -2 && x <= 0 && y >= -3 && y <= -1);
            if (!isRiver) {
              sb.add(x, y, 0, (x + y) % 2 === 0 ? '#65a365' : '#58935a', { sz: 0.4 });
            } else {
              sb.add(x, y, -0.05, '#2fa8c9', { sz: 0.32, emissive: false });
            }
          }
        }
        // Upper rear terrace
        for (x = -3; x <= 2; x++) {
          for (y = -4; y <= -2; y++) {
            var isUpperPool = (x >= -1 && x <= 0 && y >= -3);
            sb.add(x, y, 0.4, '#6d6975', { sz: 1.1 });
            sb.add(x, y, 1.5, isUpperPool ? '#45c5e0' : '#74b56c', { sz: 0.32 });
          }
        }
        // Vertical upper waterfall drop
        sb.add(-1, -1.1, 0.25, '#5ad8f0', { sx: 2.0, sy: 0.28, sz: 1.5, alpha: 0.9, emissive: true, glow: true, glowRadius: 1.8, glowColor: '#6de3ff' });
        // Main waterfall tumbling off front cliff
        sb.add(-1, 3.85, -3.5, '#53d0eb', { sx: 2.0, sy: 0.26, sz: 3.8, alpha: 0.86, emissive: true, glow: true, glowRadius: 2.2, glowColor: '#72e3ff' });
        // Tiny wooden lantern shrine
        sb.add(1.8, -0.2, 0.4, '#8b5c3e', { sx: 1.4, sy: 1.4, sz: 0.25 });
        sb.column(1.9, -0.1, 0.65, 1.8, 0.16, '#c24d3b');
        sb.column(2.9, -0.1, 0.65, 1.8, 0.16, '#c24d3b');
        sb.column(1.9, 0.9, 0.65, 1.8, 0.16, '#c24d3b');
        sb.column(2.9, 0.9, 0.65, 1.8, 0.16, '#c24d3b');
        sb.add(1.65, -0.35, 1.8, '#3f5f63', { sx: 1.9, sy: 1.9, sz: 0.3 });
        sb.add(1.9, -0.1, 2.1, '#4c7276', { sx: 1.4, sy: 1.4, sz: 0.28 });
        sb.add(2.35, 0.35, 0.9, '#ffd278', { sx: 0.4, sy: 0.4, sz: 0.45, emissive: true, glow: true, glowRadius: 2.6, glowColor: '#ffbe55' });
        // Wind-swept tree on upper terrace
        sb.roundTree(-2.3, -3.0, 1.82, ['#82d692', '#64ba78', '#4a9862'], '#6e4c36', 1.15);
        sb.pine(-3.2, 1.2, 0.4, 2, ['#4e8e62', '#3f7651']);
        // Dangling mossy vines
        var vines = [[-3, 3, 2.2], [-2, 4, 2.8], [2, 3, 2.4], [3, 2, 1.9], [4, 0, 2.1], [-4, 1, 1.8]];
        for (i = 0; i < vines.length; i++) {
          sb.add(vines[i][0] + 0.3, vines[i][1] + 0.5, -vines[i][2], '#4b8f55', { sx: 0.22, sy: 0.22, sz: vines[i][2] });
        }
        break;
      }

      case 'sakura-garden': {
        buildIslandBase(sb, 4, '#6b9459', '#5e864e', '#745946', '#54535c', rng, 1.5);
        // Winding koi pond
        for (x = -3; x <= 3; x++) {
          for (y = -1; y <= 2; y++) {
            if ((x === -3 && y === -1) || (x === 3 && y === 2)) continue;
            sb.add(x, y, 0.12, '#3d8fa8', { sz: 0.26 });
          }
        }
        // Pond stones
        var pStones = [[-3.1, 0.8], [3.1, 0.2], [2.4, -1.2], [-2.2, 2.2]];
        for (i = 0; i < pStones.length; i++) {
          sb.add(pStones[i][0], pStones[i][1], 0.32, '#8b878c', { sx: 0.72, sy: 0.72, sz: 0.4 });
        }
        // Curved vermilion arched bridge across pond
        for (i = -2; i <= 2; i++) {
          var arch = Math.cos((i / 2.2) * Math.PI * 0.5) * 0.65;
          sb.add(i * 0.58 - 0.1, -0.4, 0.38 + arch, '#cf4d3f', { sx: 0.62, sy: 1.55, sz: 0.16 });
          sb.add(i * 0.58 - 0.1, -0.42, 0.54 + arch, '#e0604c', { sx: 0.62, sy: 0.14, sz: 0.34 });
          sb.add(i * 0.58 - 0.1, 1.05, 0.54 + arch, '#e0604c', { sx: 0.62, sy: 0.14, sz: 0.34 });
        }
        // Tea pavilion
        sb.add(-3.2, -3.5, 0.35, '#9d856b', { sx: 2.8, sy: 2.1, sz: 0.28 });
        sb.add(-3.0, -3.3, 0.63, '#e8dcc8', { sx: 2.4, sy: 1.7, sz: 1.25 });
        sb.add(-2.4, -1.62, 0.9, '#ffd796', { sx: 1.2, sy: 0.1, sz: 0.72, emissive: true, glow: true, glowRadius: 2.6, glowColor: '#ffca72' });
        sb.add(-3.45, -3.75, 1.88, '#46414f', { sx: 3.3, sy: 2.6, sz: 0.26 });
        sb.add(-3.05, -3.35, 2.14, '#5a5163', { sx: 2.5, sy: 1.8, sz: 0.28 });
        sb.add(-2.5, -2.9, 2.42, '#6d6278', { sx: 1.4, sy: 0.9, sz: 0.22 });
        // 3 lush sakura cherry blossom trees
        sb.roundTree(1.8, -2.8, 0.35, ['#ffd1e1', '#f7a6c4', '#e37fa6'], '#5d3e36', 1.25);
        sb.roundTree(-2.9, 2.4, 0.35, ['#ffd9e6', '#f4abc6', '#dc7ea1'], '#5d3e36', 1.05);
        sb.roundTree(2.8, 2.1, 0.35, ['#ffd1e1', '#f29fbc', '#d77297'], '#5d3e36', 0.95);
        // Stone toro lanterns
        sb.lantern(-0.2, 2.6, 0.35, '#8f8b92', '#ffd37c', 0.85);
        sb.lantern(1.2, -1.6, 0.35, '#8f8b92', '#ffd37c', 0.85);
        break;
      }

      case 'night-rain-train': {
        // Misty valley floor & reflective river
        for (x = -5; x <= 5; x++) {
          for (y = -3; y <= 3; y++) {
            var isWater = (y >= -1 && y <= 1 && Math.abs(x) <= 2);
            sb.add(x, y, -0.5, isWater ? '#254a68' : '#2d4d3e', { sz: 0.45 });
            if (!isWater && Math.abs(x) >= 3) {
              sb.add(x, y, -0.05, '#355c47', { sz: 0.35 + (Math.abs(x) - 3) * 0.25 });
            }
          }
        }
        // Tall arched stone viaduct spanning x = -5..5 at y = -0.6..0.6
        for (x = -5; x <= 5; x++) {
          sb.add(x, -0.6, 2.35, '#646878', { sx: 1.02, sy: 1.3, sz: 0.55 });
          // Side parapet walls
          sb.add(x, -0.65, 2.9, '#515463', { sx: 1.02, sy: 0.14, sz: 0.28 });
          sb.add(x, 0.6, 2.9, '#515463', { sx: 1.02, sy: 0.14, sz: 0.28 });
          // Railway ties
          sb.add(x + 0.18, -0.35, 2.9, '#4c3e35', { sx: 0.24, sy: 0.82, sz: 0.08 });
          sb.add(x + 0.68, -0.35, 2.9, '#4c3e35', { sx: 0.24, sy: 0.82, sz: 0.08 });
        }
        // Viaduct piers
        var piers = [-4, -1.5, 1.0, 3.5];
        for (i = 0; i < piers.length; i++) {
          sb.add(piers[i], -0.55, -0.05, '#4c5060', { sx: 0.85, sy: 1.2, sz: 2.45 });
        }
        // Signal lamps along viaduct
        sb.lantern(-3.0, 0.62, 2.95, '#363946', '#ff9b54', 0.9);
        sb.lantern(2.5, 0.62, 2.95, '#363946', '#65e0b6', 0.9);
        // Dark lush pines framing the valley
        sb.pine(-4.2, -2.5, 0.4, 3, ['#274f40', '#1f3f34', '#31604d']);
        sb.pine(-3.6, 2.1, 0.3, 3, ['#274f40', '#1f3f34', '#31604d']);
        sb.pine(3.8, -2.4, 0.4, 3, ['#274f40', '#1f3f34', '#31604d']);
        sb.pine(3.9, 1.9, 0.3, 2, ['#274f40', '#1f3f34', '#31604d']);
        sb.pine(-4.4, 1.6, 0.5, 2, ['#22463a', '#1b382f']);
        break;
      }

      case 'coral-reef': {
        // Sandy terraced seabed
        buildIslandBase(sb, 4, '#d9c496', '#cab180', '#968262', '#4c5866', rng, 1.2);
        // Sculpted coral arch
        sb.add(-2.2, -1.2, 0.35, '#8c7a6b', { sx: 1.1, sy: 1.1, sz: 2.3 });
        sb.add(1.3, -1.2, 0.35, '#8c7a6b', { sx: 1.1, sy: 1.1, sz: 2.3 });
        sb.add(-2.2, -1.2, 2.45, '#9d8876', { sx: 4.6, sy: 1.1, sz: 0.78 });
        // Branching vibrant corals
        var coralSpots = [
          [-2.6, 1.4, '#ff6e9c', 1.4], [-1.9, 2.2, '#ffa452', 1.1],
          [0.2, 0.4, '#46e2cb', 1.2], [1.9, 1.6, '#ff6e9c', 1.5],
          [2.7, -0.3, '#ffb85c', 1.25], [-0.4, -2.3, '#b87dff', 1.35],
          [2.3, -2.3, '#46e2cb', 1.1]
        ];
        for (i = 0; i < coralSpots.length; i++) {
          var cs = coralSpots[i];
          sb.add(cs[0], cs[1], 0.35, cs[2], { sx: 0.48, sy: 0.48, sz: cs[3], emissive: true, glow: true, glowRadius: 1.7, glowColor: cs[2], glowAlpha: 0.28 });
          sb.add(cs[0] + 0.36, cs[1] - 0.12, 0.35 + cs[3] * 0.45, shadeHex(cs[2], 1.08), { sx: 0.36, sy: 0.36, sz: cs[3] * 0.55, emissive: true });
          sb.add(cs[0] - 0.28, cs[1] + 0.18, 0.35 + cs[3] * 0.35, shadeHex(cs[2], 0.92), { sx: 0.32, sy: 0.32, sz: cs[3] * 0.48, emissive: true });
        }
        // Tall kelp columns
        var kelps = [[-3.3, -0.8, 3.2], [-3.1, 0.5, 2.6], [3.3, 0.8, 3.1], [3.0, -1.6, 2.5]];
        for (i = 0; i < kelps.length; i++) {
          for (var kz = 0; kz < kelps[i][2]; kz += 0.55) {
            sb.add(kelps[i][0] + Math.sin(kz * 1.4) * 0.14, kelps[i][1], 0.35 + kz, kz % 1.1 < 0.55 ? '#2ca87a' : '#3ac28e', { sx: 0.3, sy: 0.3, sz: 0.58 });
          }
        }
        break;
      }

      case 'mountain-cabin': {
        buildIslandBase(sb, 4, '#dce6f2', '#cbd8e8', '#687382', '#4a5568', rng, 1.8);
        // Rear alpine ridge
        sb.add(-3.8, -3.9, 0.35, '#8b99ad', { sx: 7.4, sy: 1.8, sz: 1.1 });
        sb.add(-3.2, -3.8, 1.45, '#e8f0f9', { sx: 4.5, sy: 1.5, sz: 0.42 });
        // Cozy A-frame log cabin
        var cx = -1.6, cy = -1.6;
        sb.add(cx - 0.2, cy - 0.2, 0.35, '#5f5b66', { sx: 3.1, sy: 2.8, sz: 0.35 });
        sb.add(cx, cy, 0.7, '#87573b', { sx: 2.7, sy: 2.4, sz: 1.2 });
        // Glowing A-frame front glass window
        sb.add(cx + 0.55, cy + 2.34, 0.85, '#ffcf73', { sx: 1.6, sy: 0.14, sz: 1.0, emissive: true, glow: true, glowRadius: 3.2, glowColor: '#ffbe55' });
        // Sloped snow-draped A-frame roof
        for (i = 0; i < 6; i++) {
          var ry = cy - 0.22 + i * 0.24;
          var rw = Math.max(0.4, 2.84 - i * 0.48);
          sb.add(cx - 0.22, ry, 1.7 + i * 0.34, i % 2 === 0 ? '#5c4338' : '#705244', { sx: 3.14, sy: rw, sz: 0.22 });
          sb.add(cx - 0.22, ry + 0.04, 1.9 + i * 0.34, '#ebf2fa', { sx: 3.14, sy: Math.max(0.3, rw - 0.08), sz: 0.16 });
        }
        // Stone chimney
        sb.add(cx + 0.25, cy + 0.4, 2.6, '#757582', { sx: 0.52, sy: 0.52, sz: 1.3 });
        // Porch lantern
        sb.lantern(cx + 2.45, cy + 2.65, 0.35, '#3b3b44', '#ffd070', 1.15);
        // Frosted alpine pines
        var fp = [[-3.5, 1.2, 3], [-2.7, 2.6, 2], [2.4, 1.6, 3], [3.0, -0.6, 3], [2.2, -2.5, 2]];
        for (i = 0; i < fp.length; i++) {
          sb.pine(fp[i][0], fp[i][1], 0.35, fp[i][2], ['#dbe8f2', '#39625d', '#497a73'], '#4d3a2f');
        }
        break;
      }

      case 'cyber-lofi-room': {
        // Cutaway cozy rooftop bedroom platform
        sb.add(-3.2, -3.2, -0.5, '#2b2438', { sx: 6.4, sy: 6.4, sz: 0.5 });
        // Warm wood floor planks
        for (x = -3; x < 3; x++) {
          for (y = -3; y < 3; y++) {
            sb.add(x, y, 0, (x + y) % 2 === 0 ? '#966b4c' : '#8a6144', { sz: 0.22 });
          }
        }
        // Soft rug
        sb.add(-1.5, -0.8, 0.22, '#644f7a', { sx: 3.1, sy: 2.3, sz: 0.06 });
        sb.add(-1.3, -0.6, 0.28, '#8a6ea3', { sx: 2.7, sy: 1.9, sz: 0.03 });
        // Back left wall (x = -3) and back right wall (y = -3)
        sb.add(-3.25, -3.25, 0, '#443c59', { sx: 0.25, sy: 6.4, sz: 4.1 });
        sb.add(-3.25, -3.25, 0, '#3a324d', { sx: 6.4, sy: 0.25, sz: 4.1 });
        // Giant glowing night skyline corner window on right-back wall
        sb.add(-1.2, -3.02, 0.95, '#19223e', { sx: 3.7, sy: 0.14, sz: 2.65, emissive: true, rawColor: true });
        sb.add(-1.1, -2.99, 1.0, '#2a365c', { sx: 0.7, sy: 0.08, sz: 1.4, emissive: true, rawColor: true });
        sb.add(-0.2, -2.99, 1.0, '#253154', { sx: 0.9, sy: 0.08, sz: 2.1, emissive: true, rawColor: true });
        sb.add(0.9, -2.99, 1.0, '#323f6b', { sx: 0.6, sy: 0.08, sz: 1.7, emissive: true, rawColor: true });
        sb.add(1.6, -2.99, 1.0, '#26304f', { sx: 0.7, sy: 0.08, sz: 1.2, emissive: true, rawColor: true });
        // Window glowing mullions
        sb.add(-1.2, -2.92, 0.9, '#62567a', { sx: 3.7, sy: 0.12, sz: 0.12 });
        sb.add(0.65, -2.92, 0.95, '#62567a', { sx: 0.1, sy: 0.12, sz: 2.65 });
        // Low cozy bed with quilted blanket & pillow
        sb.add(-2.85, -1.3, 0.22, '#694635', { sx: 2.1, sy: 3.2, sz: 0.42 });
        sb.add(-2.75, -1.2, 0.64, '#dfd4c7', { sx: 1.9, sy: 0.85, sz: 0.34 });
        sb.add(-2.75, -0.35, 0.64, '#8f63a8', { sx: 1.9, sy: 2.15, sz: 0.38 });
        // Desk against window wall with dual glowing monitors & amber lamp
        sb.add(-0.4, -2.8, 0.22, '#6e4c38', { sx: 2.9, sy: 1.2, sz: 0.92 });
        sb.add(-0.1, -2.6, 1.14, '#1b1d28', { sx: 1.05, sy: 0.16, sz: 0.78 });
        sb.add(-0.02, -2.44, 1.22, '#5ad6f5', { sx: 0.89, sy: 0.06, sz: 0.62, emissive: true, glow: true, glowRadius: 1.8, glowColor: '#5ad6f5' });
        sb.add(1.05, -2.6, 1.14, '#1b1d28', { sx: 0.92, sy: 0.16, sz: 0.72 });
        sb.add(1.13, -2.44, 1.22, '#ff8cb8', { sx: 0.76, sy: 0.06, sz: 0.56, emissive: true, glow: true, glowRadius: 1.6, glowColor: '#ff8cb8' });
        // Desk lamp
        sb.add(2.05, -2.5, 1.14, '#3b3747', { sx: 0.24, sy: 0.24, sz: 0.58 });
        sb.add(1.92, -2.42, 1.72, '#ffd07d', { sx: 0.42, sy: 0.36, sz: 0.24, emissive: true, glow: true, glowRadius: 2.5, glowColor: '#ffb954' });
        // Bookshelf & potted monstera
        sb.add(-2.95, 1.8, 0.22, '#5c3f31', { sx: 0.75, sy: 1.1, sz: 2.5 });
        sb.add(-2.85, 1.9, 1.0, '#d86c70', { sx: 0.55, sy: 0.22, sz: 0.45 });
        sb.add(-2.85, 2.2, 1.0, '#6bb88e', { sx: 0.55, sy: 0.22, sz: 0.45 });
        sb.add(-2.85, 2.5, 1.0, '#e3a857', { sx: 0.55, sy: 0.22, sz: 0.45 });
        // Turntable stand
        sb.add(1.85, 1.4, 0.22, '#624234', { sx: 1.0, sy: 1.0, sz: 0.85 });
        sb.add(1.95, 1.5, 1.07, '#272630', { sx: 0.8, sy: 0.8, sz: 0.16 });
        // Potted plant
        sb.add(2.1, -0.6, 0.22, '#c77252', { sx: 0.62, sy: 0.62, sz: 0.58 });
        sb.roundTree(2.0, -0.7, 0.4, ['#58b37a', '#3f9662', '#2c754b'], '#4a7048', 0.58);
        // Sleeping voxel cat on bed!
        sb.add(-1.95, 0.5, 1.02, '#e3965b', { sx: 0.56, sy: 0.46, sz: 0.26 });
        sb.add(-1.55, 0.56, 1.06, '#e8a26a', { sx: 0.3, sy: 0.32, sz: 0.24 });
        break;
      }

      case 'space-station': {
        // Octagonal orbital conservatory deck
        for (x = -3; x <= 3; x++) {
          for (y = -3; y <= 3; y++) {
            if (Math.abs(x) + Math.abs(y) > 4.6) continue;
            sb.add(x, y, -0.5, '#3b4254', { sz: 0.5 });
            sb.add(x, y, 0, (x + y) % 2 === 0 ? '#cdd6e3' : '#b7c2d4', { sz: 0.25 });
          }
        }
        // Central glowing hydroponic core pods
        sb.add(-1.1, -1.1, 0.25, '#2b3b4e', { sx: 2.2, sy: 2.2, sz: 0.4 });
        sb.add(-0.7, -0.7, 0.65, '#42f0cf', { sx: 0.62, sy: 0.62, sz: 1.15, emissive: true, glow: true, glowRadius: 2.3, glowColor: '#42f0cf' });
        sb.add(0.15, -0.7, 0.65, '#64f59f', { sx: 0.62, sy: 0.62, sz: 0.95, emissive: true, glow: true, glowRadius: 2.1, glowColor: '#64f59f' });
        sb.add(-0.3, 0.15, 0.65, '#4cc9f0', { sx: 0.62, sy: 0.62, sz: 1.35, emissive: true, glow: true, glowRadius: 2.4, glowColor: '#4cc9f0' });
        // Translucent octagonal glass dome frame & panes
        sb.add(-2.0, -2.0, 0.25, '#9ec9f5', { sx: 4.0, sy: 4.0, sz: 2.1, alpha: 0.18, rawColor: true });
        sb.add(-1.5, -1.5, 2.35, '#a8d5ff', { sx: 3.0, sy: 3.0, sz: 0.72, alpha: 0.22, rawColor: true });
        // Structural white ribs
        sb.add(-2.05, -2.05, 0.25, '#dce5f2', { sx: 0.2, sy: 0.2, sz: 2.2 });
        sb.add(1.85, -2.05, 0.25, '#dce5f2', { sx: 0.2, sy: 0.2, sz: 2.2 });
        sb.add(-2.05, 1.85, 0.25, '#dce5f2', { sx: 0.2, sy: 0.2, sz: 2.2 });
        sb.add(1.85, 1.85, 0.25, '#dce5f2', { sx: 0.2, sy: 0.2, sz: 2.2 });
        // Communications spire on back corner
        sb.column(-2.4, -2.4, 0.25, 3.2, 0.18, '#a7b5c9');
        sb.add(-2.12, -2.12, 3.2, '#ff6b8b', { sx: 0.24, sy: 0.24, sz: 0.24, emissive: true, glow: true, glowRadius: 2.0, glowColor: '#ff6b8b' });
        break;
      }

      case 'lighthouse-cove': {
        // Ocean surround base
        for (x = -4; x <= 4; x++) {
          for (y = -4; y <= 4; y++) {
            if (Math.abs(x) + Math.abs(y) > 6.6) continue;
            sb.add(x, y, -0.45, '#1b5d82', { sz: 0.45 });
          }
        }
        // Rocky cliff island
        for (x = -3; x <= 1; x++) {
          for (y = -3; y <= 1; y++) {
            if (x + y > 0) continue;
            var ch = 0.8 + ((x === -2 && y === -2) ? 0.65 : 0.25);
            sb.add(x, y, 0, '#6a6f7a', { sz: ch });
            sb.add(x, y, ch, '#568d55', { sz: 0.28 });
          }
        }
        // Striped red-and-cream lighthouse tower
        var lx = -1.7, ly = -1.7, lz = 1.6;
        for (i = 0; i < 6; i++) {
          var lw = Math.max(1.05, 1.65 - i * 0.1);
          var loff = (1.65 - lw) * 0.5;
          sb.add(lx + loff, ly + loff, lz + i * 0.68, i % 2 === 0 ? '#f2ece1' : '#d64b42', { sx: lw, sy: lw, sz: 0.7 });
        }
        // Balcony & glowing lantern room
        sb.add(lx + 0.1, ly + 0.1, lz + 4.1, '#39404d', { sx: 1.45, sy: 1.45, sz: 0.18 });
        sb.add(lx + 0.3, ly + 0.3, lz + 4.28, '#ffe082', { sx: 1.05, sy: 1.05, sz: 0.85, emissive: true, glow: true, glowRadius: 4.0, glowColor: '#ffd166' });
        sb.add(lx + 0.18, ly + 0.18, lz + 5.13, '#c83e36', { sx: 1.29, sy: 1.29, sz: 0.38 });
        sb.add(lx + 0.42, ly + 0.42, lz + 5.51, '#d64b42', { sx: 0.8, sy: 0.8, sz: 0.32 });
        // Keeper's cottage
        buildCottage(sb, -3.3, -0.2, 1.05, 1.9, 1.7, '#ece2d3', '#526075', '#4b3b34', '#ffcf73');
        // Wooden dock extending into ocean
        sb.add(0.4, 0.4, 0.25, '#8c6244', { sx: 2.6, sy: 0.9, sz: 0.16 });
        sb.add(0.8, 0.4, -0.1, '#5e3f2b', { sx: 0.2, sy: 0.2, sz: 0.4 });
        sb.add(2.6, 0.4, -0.1, '#5e3f2b', { sx: 0.2, sy: 0.2, sz: 0.4 });
        sb.add(2.6, 1.1, -0.1, '#5e3f2b', { sx: 0.2, sy: 0.2, sz: 0.4 });
        break;
      }

      case 'desert-oasis': {
        buildIslandBase(sb, 4, '#e0b377', '#d1a166', '#b8764b', '#7d4d34', rng, 1.5);
        // Natural sandstone arch at back-left
        sb.add(-3.4, -2.5, 0.35, '#c47a4e', { sx: 1.2, sy: 1.2, sz: 2.8 });
        sb.add(-0.6, -2.5, 0.35, '#c47a4e', { sx: 1.2, sy: 1.2, sz: 2.8 });
        sb.add(-3.4, -2.5, 3.05, '#d68c5c', { sx: 4.0, sy: 1.2, sz: 0.8 });
        // Glowing turquoise oasis pool
        for (x = -1; x <= 2; x++) {
          for (y = 0; y <= 2; y++) {
            if (x === 2 && y === 2) continue;
            sb.add(x, y, 0.1, '#2dc5b8', { sz: 0.28, emissive: false });
          }
        }
        // Date palm trees
        var palms = [[-2.0, 1.5, 3.0], [2.4, -1.6, 3.4], [2.8, 1.2, 2.5]];
        for (i = 0; i < palms.length; i++) {
          var pm = palms[i];
          for (var pz = 0; pz < pm[2]; pz += 0.55) {
            sb.add(pm[0] + pz * 0.08, pm[1], 0.35 + pz, '#8c5d3b', { sx: 0.34, sy: 0.34, sz: 0.58 });
          }
          var topX = pm[0] + pm[2] * 0.08;
          var topZ = 0.35 + pm[2];
          sb.add(topX - 0.9, pm[1], topZ, '#4a9e5c', { sx: 2.1, sy: 0.48, sz: 0.24 });
          sb.add(topX, pm[1] - 0.9, topZ, '#3c874d', { sx: 0.48, sy: 2.1, sz: 0.24 });
          sb.add(topX - 0.25, pm[1] - 0.25, topZ + 0.18, '#5eb86c', { sx: 0.85, sy: 0.85, sz: 0.24 });
        }
        // Woven lantern tent
        sb.add(-2.4, -0.4, 0.35, '#a84f48', { sx: 1.7, sy: 1.5, sz: 1.0 });
        sb.add(-2.2, -0.2, 1.35, '#e89d58', { sx: 1.3, sy: 1.1, sz: 0.55 });
        sb.add(-1.9, 0.1, 1.9, '#c7614e', { sx: 0.7, sy: 0.5, sz: 0.36 });
        sb.lantern(-0.5, -0.4, 0.35, '#4c342b', '#ffd073', 0.9);
        break;
      }

      case 'autumn-windmill': {
        buildIslandBase(sb, 4, '#7d9148', '#8d8242', '#6b4d38', '#4f4a52', rng, 1.6);
        // Winding harvest creek
        for (x = -4; x <= 4; x++) {
          sb.add(x, 2.0 + Math.round(Math.sin(x * 0.6) * 0.4), 0.12, '#3d8ea8', { sz: 0.24 });
        }
        // Tall timber & stone windmill tower
        sb.add(-1.8, -2.0, 0.35, '#7c767d', { sx: 2.4, sy: 2.4, sz: 1.3 });
        sb.add(-1.55, -1.75, 1.65, '#d9c5a3', { sx: 1.9, sy: 1.9, sz: 2.2 });
        // Warm windmill windows
        sb.add(-0.8, 0.14, 2.35, '#ffd073', { sx: 0.48, sy: 0.12, sz: 0.52, emissive: true, glow: true, glowRadius: 2.2, glowColor: '#ffbe55' });
        sb.add(-1.75, -1.95, 3.85, '#9e4738', { sx: 2.3, sy: 2.3, sz: 0.48 });
        sb.add(-1.45, -1.65, 4.33, '#b55442', { sx: 1.7, sy: 1.7, sz: 0.48 });
        // Golden & crimson maple trees
        sb.roundTree(1.8, -2.2, 0.35, ['#f5b041', '#d97834', '#b84f2c'], '#5c3b2c', 1.2);
        sb.roundTree(-3.2, 0.6, 0.35, ['#e65c4f', '#c7423c', '#9e2e2f'], '#5c3b2c', 1.0);
        sb.roundTree(2.8, 0.4, 0.35, ['#f7c954', '#e09636', '#bd6828'], '#5c3b2c', 0.95);
        // Haystacks
        sb.add(0.8, 0.4, 0.35, '#d6a645', { sx: 1.1, sy: 0.9, sz: 0.72 });
        sb.add(0.95, 0.55, 1.07, '#e3b859', { sx: 0.8, sy: 0.6, sz: 0.42 });
        sb.lantern(-0.2, 0.8, 0.35, '#423938', '#ffca6b', 1.05);
        break;
      }

      case 'crystal-cavern': {
        // Dark basalt cavern terrace framing glowing cyan underground river
        for (x = -4; x <= 4; x++) {
          for (y = -4; y <= 4; y++) {
            if (Math.abs(x) + Math.abs(y) > 6.6) continue;
            var isRiverC = (y >= -1 && y <= 1);
            sb.add(x, y, isRiverC ? -0.25 : 0, isRiverC ? '#1ea8c7' : ((x + y) % 2 ? '#2c293d' : '#353147'), {
              sz: isRiverC ? 0.35 : 0.42,
              emissive: isRiverC,
              glow: isRiverC && (x % 2 === 0),
              glowRadius: 1.5,
              glowColor: '#3ee0f5',
              glowAlpha: 0.18
            });
          }
        }
        // Towering faceted amethyst & aqua crystal clusters
        var crystals = [
          [-2.8, -2.8, '#b474ff', 3.3, 0.9], [-2.0, -2.2, '#7d5cff', 2.2, 0.7],
          [1.8, -2.8, '#4be2f5', 3.1, 0.85], [2.5, -2.1, '#8cf5ff', 1.9, 0.62],
          [-2.6, 2.2, '#4be2f5', 2.5, 0.75], [2.3, 2.0, '#c27dff', 2.8, 0.82],
          [0.2, -3.1, '#ff85d8', 2.1, 0.68]
        ];
        for (i = 0; i < crystals.length; i++) {
          var cr = crystals[i];
          sb.add(cr[0], cr[1], 0.4, cr[2], { sx: cr[4], sy: cr[4], sz: cr[3], emissive: true, glow: true, glowRadius: 2.5, glowColor: cr[2], glowAlpha: 0.42 });
          sb.add(cr[0] + cr[4] * 0.18, cr[1] + cr[4] * 0.18, 0.4 + cr[3], shadeHex(cr[2], 1.15), { sx: cr[4] * 0.64, sy: cr[4] * 0.64, sz: 0.55, emissive: true });
        }
        break;
      }

      case 'cloud-observatory': {
        // Marble & brass terrace floating above clouds
        for (x = -3; x <= 3; x++) {
          for (y = -3; y <= 3; y++) {
            if (Math.abs(x) + Math.abs(y) > 4.8) continue;
            sb.add(x, y, -0.45, '#596178', { sz: 0.45 });
            sb.add(x, y, 0, (x + y) % 2 === 0 ? '#ede6d8' : '#dcd4c4', { sz: 0.28 });
          }
        }
        // Brass perimeter pillars
        var obP = [[-2, 2], [2, 2], [2, -2], [-2, -2]];
        for (i = 0; i < obP.length; i++) {
          sb.lantern(obP[i][0], obP[i][1], 0.28, '#c99f54', '#ffe08a', 0.95);
        }
        // Domed copper observatory
        sb.add(-1.6, -1.6, 0.28, '#dfd7c8', { sx: 2.9, sy: 2.9, sz: 1.5 });
        sb.add(-1.7, -1.7, 1.78, '#b8764c', { sx: 3.1, sy: 3.1, sz: 0.45 });
        sb.add(-1.4, -1.4, 2.23, '#4c9c8e', { sx: 2.5, sy: 2.5, sz: 0.68 });
        sb.add(-1.05, -1.05, 2.91, '#5cb5a5', { sx: 1.8, sy: 1.8, sz: 0.52 });
        sb.add(-0.6, -0.6, 3.43, '#70ccbc', { sx: 0.9, sy: 0.9, sz: 0.36 });
        // Protruding brass telescope
        sb.add(0.4, 0.2, 2.7, '#d9ad5b', { sx: 1.65, sy: 0.48, sz: 0.48, emissive: false });
        sb.add(1.9, 0.14, 2.64, '#f0c975', { sx: 0.28, sy: 0.6, sz: 0.6 });
        // Warm observatory entrance
        sb.add(-0.4, 1.24, 0.35, '#ffd782', { sx: 0.8, sy: 0.12, sz: 1.0, emissive: true, glow: true, glowRadius: 2.5, glowColor: '#ffca6b' });
        break;
      }

      case 'greenhouse-rain': {
        // Cobblestone patio base
        buildIslandBase(sb, 4, '#6d7078', '#5e626a', '#514e54', '#3b3c44', rng, 1.2);
        // Dark-iron Victorian conservatory floor
        sb.add(-2.9, -2.9, 0.35, '#9a8e80', { sx: 5.8, sy: 5.8, sz: 0.14 });
        // Interior lush planters & glowing glass terrariums
        sb.add(-2.4, -2.4, 0.49, '#5e4232', { sx: 1.8, sy: 1.1, sz: 0.55 });
        sb.roundTree(-2.0, -2.1, 0.6, ['#5eb878', '#469c60', '#337d4a'], '#523b2c', 0.72);
        sb.add(0.8, -2.4, 0.49, '#5e4232', { sx: 1.7, sy: 1.1, sz: 0.55 });
        sb.add(1.25, -2.05, 1.04, '#8ff7c8', { sx: 0.7, sy: 0.7, sz: 0.82, emissive: true, glow: true, glowRadius: 2.2, glowColor: '#78f0be', glowAlpha: 0.4 });
        sb.add(-2.4, 0.8, 0.49, '#5e4232', { sx: 1.2, sy: 1.5, sz: 0.55 });
        sb.roundTree(-2.2, 1.1, 0.6, ['#78cf88', '#56ab68', '#3c874e'], '#4d3a2c', 0.65);
        // Warm cozy tea table & glowing amber lantern inside
        sb.add(-0.2, -0.2, 0.49, '#7a543c', { sx: 1.25, sy: 1.25, sz: 0.62 });
        sb.add(0.24, 0.24, 1.11, '#ffd478', { sx: 0.38, sy: 0.38, sz: 0.45, emissive: true, glow: true, glowRadius: 3.1, glowColor: '#ffbe55' });
        // Translucent arched glass conservatory walls & roof
        sb.add(-2.9, -2.9, 0.49, '#a5d8e6', { sx: 5.8, sy: 5.8, sz: 2.35, alpha: 0.16, rawColor: true });
        sb.add(-2.4, -2.4, 2.84, '#b8e4f0', { sx: 4.8, sy: 4.8, sz: 0.7, alpha: 0.18, rawColor: true });
        sb.add(-1.5, -1.5, 3.54, '#cbeaf2', { sx: 3.0, sy: 3.0, sz: 0.48, alpha: 0.2, rawColor: true });
        // Dark-iron structural ribs
        var ironCorners = [[-2.9, -2.9], [2.72, -2.9], [-2.9, 2.72], [2.72, 2.72]];
        for (i = 0; i < ironCorners.length; i++) {
          sb.add(ironCorners[i][0], ironCorners[i][1], 0.49, '#2b3438', { sx: 0.18, sy: 0.18, sz: 2.4 });
        }
        sb.add(-2.9, -2.9, 2.8, '#2b3438', { sx: 5.8, sy: 0.16, sz: 0.14 });
        sb.add(-2.9, 2.74, 2.8, '#2b3438', { sx: 5.8, sy: 0.16, sz: 0.14 });
        sb.add(-2.9, -2.9, 2.8, '#2b3438', { sx: 0.16, sy: 5.8, sz: 0.14 });
        sb.add(2.74, -2.9, 2.8, '#2b3438', { sx: 0.16, sy: 5.8, sz: 0.14 });
        break;
      }

      default:
        buildIslandBase(sb, 4, '#5a8f54', '#4f824a', '#7c5a40', '#51505a', rng, 1.5);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Sky Gradient & Backdrop Painter
  // ---------------------------------------------------------------------------
  function getSkyPalette(worldId, tod) {
    if (worldId === 'coral-reef') {
      return tod === 'day'
        ? ['#0f5e8c', '#1888ad', '#0a3a59']
        : ['#041f36', '#083a5c', '#021221'];
    }
    if (worldId === 'space-station') {
      return ['#060816', '#101433', '#1c1842'];
    }
    if (worldId === 'crystal-cavern') {
      return ['#0a0718', '#15102c', '#1e163d'];
    }
    if (worldId === 'cyber-lofi-room') {
      return tod === 'day'
        ? ['#3a4068', '#68598a', '#2d2442']
        : ['#0e0d1d', '#1c1736', '#281d42'];
    }
    if (tod === 'morning') return ['#4e6ea8', '#a89ac9', '#f5c29b'];
    if (tod === 'day') return ['#3c7dc4', '#72b0e6', '#d6ecf7'];
    if (tod === 'sunset') return ['#2b2854', '#8f4772', '#f29463'];
    return ['#0a0f22', '#131d3b', '#1c2b4f'];
  }

  function drawSky(ctx, w, h, worldId, tod, t, stars) {
    var pal = getSkyPalette(worldId, tod);
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pal[0]);
    g.addColorStop(0.55, pal[1]);
    g.addColorStop(1, pal[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var showStars = (tod === 'night' || tod === 'sunset' || worldId === 'space-station' || worldId === 'crystal-cavern');
    if (worldId === 'coral-reef') showStars = false;

    if (showStars) {
      var starAlphaBase = tod === 'sunset' ? 0.45 : worldId === 'space-station' ? 0.92 : 0.78;
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var tw = 0.55 + 0.45 * Math.sin(t * st.speed + st.phase);
        ctx.fillStyle = 'rgba(255,250,235,' + (starAlphaBase * tw * st.alpha).toFixed(3) + ')';
        ctx.fillRect(st.x * w, st.y * h, st.size, st.size);
      }
    }

    // Ringed pastel planet for space-station
    if (worldId === 'space-station') {
      var px = w * 0.79, py = h * 0.23, pr = Math.min(w, h) * 0.085;
      drawGlowOrb(ctx, px, py, pr * 2.2, '#7b9cff', 0.22);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(235,205,255,0.48)';
      ctx.lineWidth = Math.max(2, pr * 0.14);
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      var pg = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr);
      pg.addColorStop(0, '#f2d8ff');
      pg.addColorStop(0.55, '#9d8ee0');
      pg.addColorStop(1, '#3b2f6b');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(235,205,255,0.68)';
      ctx.lineWidth = Math.max(2, pr * 0.14);
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    } else if (worldId !== 'coral-reef' && worldId !== 'crystal-cavern') {
      // Moon or Sun
      var cx = w * 0.82;
      var cy = tod === 'morning' ? h * 0.26 : tod === 'day' ? h * 0.2 : tod === 'sunset' ? h * 0.34 : h * 0.22;
      var cr = Math.min(w, h) * (tod === 'sunset' ? 0.068 : 0.044);
      if (tod === 'night') {
        drawGlowOrb(ctx, cx, cy, cr * 4.5, '#b8d4ff', 0.25);
        ctx.fillStyle = '#f2f5ff';
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var sunCol = tod === 'sunset' ? '#ffaa66' : tod === 'morning' ? '#ffdf9e' : '#fff7cf';
        drawGlowOrb(ctx, cx, cy, cr * 5.2, sunCol, tod === 'sunset' ? 0.42 : 0.28);
        ctx.fillStyle = sunCol;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle aurora ribbons for mountain-cabin
    if (worldId === 'mountain-cabin' && (tod === 'night' || tod === 'sunset')) {
      ctx.save();
      for (var band = 0; band < 3; band++) {
        ctx.beginPath();
        var baseY = h * (0.14 + band * 0.065);
        ctx.moveTo(0, baseY);
        for (var sx = 0; sx <= w; sx += w / 24) {
          var wave = Math.sin(sx * 0.005 + t * (0.28 + band * 0.08) + band * 1.8) * h * 0.04;
          ctx.lineTo(sx, baseY + wave);
        }
        ctx.lineTo(w, baseY + h * 0.14);
        ctx.lineTo(0, baseY + h * 0.14);
        ctx.closePath();
        var ag = ctx.createLinearGradient(0, baseY - h * 0.04, 0, baseY + h * 0.14);
        var acol = band % 2 === 0 ? '#4ff5b4' : '#53c8ff';
        ag.addColorStop(0, rgba(acol, 0));
        ag.addColorStop(0.4, rgba(acol, tod === 'night' ? 0.18 : 0.09));
        ag.addColorStop(1, rgba(acol, 0));
        ctx.fillStyle = ag;
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle drifting voxel clouds for outdoor worlds
    if (worldId !== 'coral-reef' && worldId !== 'space-station' && worldId !== 'crystal-cavern' && worldId !== 'cyber-lofi-room') {
      var cloudCol = tod === 'night' ? 'rgba(130,150,200,0.08)'
        : tod === 'sunset' ? 'rgba(255,180,150,0.16)'
        : worldId === 'cloud-observatory' ? 'rgba(255,235,245,0.22)'
        : 'rgba(255,255,255,0.22)';
      ctx.fillStyle = cloudCol;
      for (var c = 0; c < 5; c++) {
        var cw = w * (0.12 + (c % 3) * 0.04);
        var ch = h * 0.032;
        var speed = 4 + c * 1.4;
        var cxPos = ((t * speed + c * w * 0.24) % (w + cw * 2)) - cw;
        var cyPos = h * (0.12 + (c % 3) * 0.1);
        ctx.fillRect(cxPos, cyPos, cw, ch);
        ctx.fillRect(cxPos + cw * 0.18, cyPos - ch * 0.65, cw * 0.56, ch * 0.72);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Dynamic Per-World Animated Layer (locked 60fps, aligned to diorama orbit)
  // ---------------------------------------------------------------------------
  function resolveSeason(season) {
    if (season === 'spring' || season === 'summer' || season === 'autumn' || season === 'winter') {
      return season;
    }
    var m = new Date().getMonth();
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }

  function resolveWeather(weatherOverride, season) {
    if (weatherOverride === 'clear' || weatherOverride === 'rain' || weatherOverride === 'snow' || weatherOverride === 'fog') {
      return weatherOverride;
    }
    if (season === 'winter') return 'snow';
    return 'auto';
  }

  function drawDynamicWorldFX(ctx, m, worldId, tod, t, particles, suppressPrecip) {
    var i, p;

    switch (worldId) {
      case 'campfire-village': {
        // Flickering voxel flame core
        var fp = isoProject(m, 0.55, 0.55, 0.68);
        var flick = 0.88 + 0.18 * Math.sin(t * 9.5) + 0.08 * Math.sin(t * 17.2);
        drawGlowOrb(ctx, fp.x, fp.y, m.tw * 4.4 * flick, '#ff9842', tod === 'night' ? 0.34 : 0.18);
        drawVoxel(ctx, m, 0.42, 0.42, 0.65, '#ff8e2b', {
          sx: 0.28, sy: 0.28, sz: 0.42 * flick, emissive: true, noOutline: true, timeOfDay: tod
        });
        drawVoxel(ctx, m, 0.48, 0.48, 0.82, '#ffe066', {
          sx: 0.16, sy: 0.16, sz: 0.32 * flick, emissive: true, noOutline: true, timeOfDay: tod
        });
        // Rising embers
        for (i = 0; i < 14; i++) {
          var life = (t * 0.45 + i * 0.21) % 1;
          var ex = fp.x + Math.sin(t * 2.4 + i * 1.9) * m.tw * (0.4 + life * 0.9);
          var ey = fp.y - life * m.vh * 4.2;
          ctx.fillStyle = rgba(i % 2 === 0 ? '#ffd166' : '#ff8c42', (1 - life) * 0.9);
          ctx.fillRect(ex, ey, 2.5, 2.5);
        }
        // Soft fireflies
        for (i = 0; i < 12; i++) {
          var fx = m.ox + Math.sin(t * (0.45 + i * 0.04) + i * 2.1) * m.tw * 6.5;
          var fy = m.oy + Math.cos(t * (0.38 + i * 0.05) + i * 1.7) * m.th * 4.2 - m.vh * 1.5;
          var fa = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.8 + i));
          drawGlowOrb(ctx, fx, fy, 6, '#e8ff99', fa * 0.7);
        }
        break;
      }

      case 'floating-waterfall': {
        // Animated rushing waterfall foam streaks
        for (i = 0; i < 12; i++) {
          var wf = (t * 1.45 + i * 0.29) % 1;
          var wp = isoProject(m, -0.85 + (i % 6) * 0.32, 4.02, 0.25 - wf * 3.8);
          ctx.fillStyle = 'rgba(220,252,255,' + ((1 - wf * 0.35) * 0.75).toFixed(3) + ')';
          ctx.fillRect(wp.x - 2, wp.y, 4, m.vh * 0.65);
        }
        // Mist cloud puffs at waterfall base
        for (i = 0; i < 5; i++) {
          var mp = isoProject(m, -0.6 + i * 0.4, 4.15, -3.55 + Math.sin(t * 1.2 + i) * 0.14);
          drawGlowOrb(ctx, mp.x, mp.y, m.tw * (1.2 + 0.2 * Math.sin(t * 1.5 + i)), '#d8f6ff', 0.32);
        }
        break;
      }

      case 'sakura-garden': {
        // Swimming koi fish in pond
        for (i = 0; i < 4; i++) {
          var ka = t * 0.48 + i * 1.57;
          var kp = isoProject(m, Math.cos(ka) * 1.6, 0.55 + Math.sin(ka) * 0.85, 0.38);
          ctx.fillStyle = i % 2 === 0 ? '#ff7c4f' : '#fff0e6';
          ctx.beginPath();
          ctx.arc(kp.x, kp.y, Math.max(2.2, m.tw * 0.14), 0, Math.PI * 2);
          ctx.fill();
        }
        // Drifting pink sakura petals across viewport
        for (i = 0; i < particles.length; i++) {
          p = particles[i];
          var px = ((p.x + t * p.vx + Math.sin(t * 1.4 + p.phase) * 0.03) % 1.05 + 1.05) % 1.05 - 0.02;
          var py = ((p.y + t * p.vy) % 1.05 + 1.05) % 1.05 - 0.02;
          ctx.fillStyle = rgba(i % 3 === 0 ? '#ffe0eb' : '#f7a6c6', 0.78);
          ctx.fillRect(px * m.w, py * m.h, p.size * 1.4, p.size * 0.85);
        }
        break;
      }

      case 'night-rain-train': {
        // Animated multi-car voxel passenger train gliding across the viaduct!
        var span = 18;
        var headX = ((t * 2.15) % span) - 9.0;
        var cars = 4;
        for (var c = 0; c < cars; c++) {
          var cx = headX - c * 1.85;
          if (cx < -5.2 || cx > 5.0) continue;
          var bodyCol = c === 0 ? '#3f4a66' : '#4a5572';
          drawVoxel(ctx, m, cx, -0.32, 3.0, bodyCol, {
            sx: 1.6, sy: 0.76, sz: 0.82, timeOfDay: tod
          });
          // Roof highlight
          drawVoxel(ctx, m, cx, -0.32, 3.82, '#626d8a', {
            sx: 1.6, sy: 0.76, sz: 0.14, timeOfDay: tod
          });
          // Glowing warm passenger windows
          for (var win = 0; win < 3; win++) {
            drawVoxel(ctx, m, cx + 0.18 + win * 0.46, 0.43, 3.3, '#ffd884', {
              sx: 0.3, sy: 0.06, sz: 0.32, emissive: true, glow: true, glowRadius: 1.25, glowColor: '#ffbf5e', glowAlpha: 0.32, noOutline: true, timeOfDay: tod
            });
          }
          // Headlight glow cone on locomotive
          if (c === 0) {
            var hp = isoProject(m, cx + 1.65, 0.06, 3.35);
            drawGlowOrb(ctx, hp.x + m.tw * 0.7, hp.y + m.th * 0.35, m.tw * 2.3, '#fff0b8', 0.42);
          }
        }
        // Diagonal cozy rain streaks
        if (!suppressPrecip) {
          drawRain(ctx, m.w, m.h, t, particles, 0.28);
        }
        break;
      }

      case 'coral-reef': {
        // Diagonal undulating caustic sunbeams
        ctx.save();
        for (i = 0; i < 4; i++) {
          var bx = m.w * (0.18 + i * 0.2) + Math.sin(t * 0.35 + i) * m.w * 0.03;
          var bg = ctx.createLinearGradient(bx, 0, bx - m.w * 0.12, m.h * 0.85);
          bg.addColorStop(0, 'rgba(130,245,255,0.14)');
          bg.addColorStop(1, 'rgba(130,245,255,0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + m.w * 0.075, 0);
          ctx.lineTo(bx - m.w * 0.06, m.h * 0.88);
          ctx.lineTo(bx - m.w * 0.15, m.h * 0.88);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        // Tiny darting schools of tropical fish
        for (i = 0; i < 10; i++) {
          var fa = t * (0.45 + (i % 3) * 0.12) + i * 0.9;
          var fp2 = isoProject(m, Math.cos(fa) * 2.4, Math.sin(fa * 0.9) * 1.9, 1.4 + Math.sin(t * 1.6 + i) * 0.35);
          ctx.fillStyle = i % 3 === 0 ? '#ffd166' : i % 3 === 1 ? '#ff7ab8' : '#7ef9ff';
          ctx.fillRect(fp2.x, fp2.y, Math.max(3, m.tw * 0.22), Math.max(2, m.tw * 0.12));
        }
        // Rising bubbles
        for (i = 0; i < 18; i++) {
          var bl = (t * 0.22 + i * 0.13) % 1;
          var bp = isoProject(m, -2.5 + (i % 7) * 0.85, -1.2 + (i % 5) * 0.7, 0.5 + bl * 4.8);
          ctx.strokeStyle = 'rgba(200,250,255,' + ((1 - bl) * 0.65).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(bp.x + Math.sin(t * 2 + i) * 4, bp.y, 1.5 + (i % 3), 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      }

      case 'mountain-cabin': {
        // Soft rising chimney smoke puffs
        for (i = 0; i < 6; i++) {
          var sl = (t * 0.28 + i * 0.16) % 1;
          var sp = isoProject(m, -1.1, -0.95, 3.9 + sl * 2.8);
          drawGlowOrb(ctx, sp.x + sl * 18, sp.y, m.tw * (0.45 + sl * 0.75), '#e4edf7', (1 - sl) * 0.24);
        }
        // Gentle multi-depth snowfall
        if (!suppressPrecip) {
          for (i = 0; i < particles.length; i++) {
            p = particles[i];
            var sx = ((p.x + Math.sin(t * 0.7 + p.phase) * 0.025 + t * 0.008) % 1 + 1) % 1;
            var sy = ((p.y + t * p.vy * 0.85) % 1 + 1) % 1;
            ctx.fillStyle = 'rgba(240,248,255,' + (0.45 + p.size * 0.12).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(sx * m.w, sy * m.h, p.size * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }

      case 'cyber-lofi-room': {
        // Spinning vinyl record glint on turntable
        var tp = isoProject(m, 2.35, 1.9, 1.24);
        ctx.fillStyle = '#181720';
        ctx.beginPath();
        ctx.ellipse(tp.x, tp.y, m.tw * 0.36, m.th * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        var ang = t * 2.2;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(tp.x + Math.cos(ang) * m.tw * 0.18, tp.y + Math.sin(ang) * m.th * 0.18, 1.8, 0, Math.PI * 2);
        ctx.fill();
        // Subtle animated equalizer bar glow on primary monitor
        var mp2 = isoProject(m, 0.35, -2.4, 1.48);
        for (i = 0; i < 4; i++) {
          var bh = (0.3 + 0.7 * Math.abs(Math.sin(t * (2.6 + i * 0.7) + i))) * m.vh * 0.4;
          ctx.fillStyle = 'rgba(180,250,255,0.75)';
          ctx.fillRect(mp2.x - m.tw * 0.25 + i * m.tw * 0.16, mp2.y - bh, m.tw * 0.1, bh);
        }
        // Subtle ambient rain streaks across window pane
        var wp1 = isoProject(m, -1.1, -2.95, 3.5);
        var wp2 = isoProject(m, 2.4, -2.95, 1.0);
        var wxMin = Math.min(wp1.x, wp2.x);
        var wxMax = Math.max(wp1.x, wp2.x);
        var wyMin = Math.min(wp1.y, wp2.y);
        var wyMax = Math.max(wp1.y, wp2.y);
        ctx.strokeStyle = 'rgba(170,215,255,0.34)';
        ctx.lineWidth = 1;
        for (i = 0; i < 12; i++) {
          var ry = wyMin + ((t * 42 + i * 29) % Math.max(10, wyMax - wyMin));
          var rx = wxMin + ((i * 19.7) % Math.max(10, wxMax - wxMin));
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 2, ry + 8);
          ctx.stroke();
        }
        break;
      }

      case 'space-station': {
        // Slowly rotating solar array wings flanking the orbital habitat
        var center = isoProject(m, 0, 0, 0.3);
        var wingAng = t * 0.16;
        for (var side = -1; side <= 1; side += 2) {
          ctx.save();
          ctx.translate(center.x + side * m.tw * 4.5, center.y - side * m.th * 2.1);
          ctx.rotate(side * 0.45 + Math.sin(wingAng) * 0.08);
          ctx.fillStyle = '#334d7a';
          ctx.fillRect(-m.tw * 1.4, -m.th * 0.55, m.tw * 2.8, m.th * 1.1);
          ctx.strokeStyle = '#8cc2ff';
          ctx.lineWidth = 1;
          ctx.strokeRect(-m.tw * 1.4, -m.th * 0.55, m.tw * 2.8, m.th * 1.1);
          ctx.beginPath();
          ctx.moveTo(0, -m.th * 0.55);
          ctx.lineTo(0, m.th * 0.55);
          ctx.stroke();
          ctx.restore();
        }
        // Blinking beacon pulse
        var bp2 = isoProject(m, -2.0, -2.0, 3.32);
        var pulse = Math.max(0, Math.sin(t * 3.1));
        drawGlowOrb(ctx, bp2.x, bp2.y, m.tw * (0.9 + pulse * 1.1), '#ff6b8b', pulse * 0.65);
        break;
      }

      case 'lighthouse-cove': {
        // Rotating volumetric golden lighthouse beam!
        var beamOrigin = isoProject(m, -0.88, -0.88, 6.25);
        var beamAngle = t * 0.48;
        var beamLen = Math.max(m.w, m.h) * 0.42;
        ctx.save();
        ctx.translate(beamOrigin.x, beamOrigin.y);
        ctx.rotate(beamAngle);
        var bg2 = ctx.createLinearGradient(0, 0, beamLen, 0);
        bg2.addColorStop(0, tod === 'night' ? 'rgba(255,232,148,0.42)' : 'rgba(255,238,175,0.2)');
        bg2.addColorStop(1, 'rgba(255,232,148,0)');
        ctx.fillStyle = bg2;
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(beamLen, -beamLen * 0.14);
        ctx.lineTo(beamLen, beamLen * 0.14);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // Bobbing sailboat
        var bob = Math.sin(t * 1.9) * 0.08;
        drawVoxel(ctx, m, 2.2, 2.4, 0.1 + bob, '#b56e45', { sx: 1.0, sy: 0.56, sz: 0.28, timeOfDay: tod });
        drawVoxel(ctx, m, 2.65, 2.62, 0.38 + bob, '#f2eee6', { sx: 0.12, sy: 0.12, sz: 1.05, timeOfDay: tod });
        drawVoxel(ctx, m, 2.65, 2.62, 0.62 + bob, '#faf6ef', { sx: 0.48, sy: 0.08, sz: 0.68, timeOfDay: tod });
        break;
      }

      case 'desert-oasis': {
        // Gentle shooting star across twilight sky
        var stCycle = (t * 0.18) % 1;
        if (stCycle < 0.25) {
          var prog = stCycle / 0.25;
          var sx0 = m.w * (0.15 + prog * 0.42);
          var sy0 = m.h * (0.08 + prog * 0.16);
          var sg = ctx.createLinearGradient(sx0, sy0, sx0 - 65, sy0 - 24);
          sg.addColorStop(0, 'rgba(255,245,210,0.92)');
          sg.addColorStop(1, 'rgba(255,245,210,0)');
          ctx.strokeStyle = sg;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.lineTo(sx0 - 65, sy0 - 24);
          ctx.stroke();
        }
        // Soft water shimmer on oasis
        var op = isoProject(m, 0.5, 1.0, 0.42);
        drawGlowOrb(ctx, op.x, op.y, m.tw * (1.7 + 0.15 * Math.sin(t * 2.2)), '#42f5e6', 0.14);
        break;
      }

      case 'autumn-windmill': {
        // Rotating 4-blade timber-and-canvas windmill sails!
        var hub = isoProject(m, -0.6, 0.25, 3.1);
        ctx.save();
        ctx.translate(hub.x, hub.y);
        ctx.rotate(t * 0.52);
        var bladeLen = m.tw * 2.95;
        for (i = 0; i < 4; i++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.fillStyle = '#5c3c29';
          ctx.fillRect(-2.5, 0, 5, bladeLen);
          ctx.fillStyle = '#efe0c2';
          ctx.fillRect(3, bladeLen * 0.22, m.tw * 0.58, bladeLen * 0.72);
          ctx.strokeStyle = '#9e7c56';
          ctx.lineWidth = 1;
          ctx.strokeRect(3, bladeLen * 0.22, m.tw * 0.58, bladeLen * 0.72);
        }
        ctx.fillStyle = '#472d1e';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(3, m.tw * 0.22), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // Drifting autumn maple leaves
        for (i = 0; i < particles.length; i++) {
          p = particles[i];
          var lx = ((p.x + t * p.vx * 1.1 + Math.sin(t * 1.6 + p.phase) * 0.03) % 1.04 + 1.04) % 1.04 - 0.02;
          var ly = ((p.y + t * p.vy * 0.9) % 1.04 + 1.04) % 1.04 - 0.02;
          ctx.fillStyle = rgba(i % 3 === 0 ? '#f5b041' : i % 3 === 1 ? '#e65c4f' : '#d97834', 0.85);
          ctx.fillRect(lx * m.w, ly * m.h, p.size * 1.35, p.size * 0.9);
        }
        break;
      }

      case 'crystal-cavern': {
        // Bobbing lantern rowboat drifting slowly along the glowing cyan river
        var driftX = Math.sin(t * 0.32) * 1.6;
        var boatBob = Math.sin(t * 1.8) * 0.06;
        drawVoxel(ctx, m, driftX - 0.5, -0.25, 0.14 + boatBob, '#6e4c38', { sx: 1.1, sy: 0.62, sz: 0.26, timeOfDay: tod });
        drawVoxel(ctx, m, driftX + 0.28, -0.05, 0.4 + boatBob, '#ffd978', {
          sx: 0.22, sy: 0.22, sz: 0.26, emissive: true, glow: true, glowRadius: 2.2, glowColor: '#ffd166', noOutline: true, timeOfDay: tod
        });
        // Floating luminous spores
        for (i = 0; i < 18; i++) {
          var sx2 = m.ox + Math.sin(t * 0.3 + i * 1.7) * m.tw * 5.8;
          var sy2 = m.oy + Math.cos(t * 0.25 + i * 2.3) * m.th * 4.5 - m.vh * 2.0;
          var sa = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.5 + i));
          drawGlowOrb(ctx, sx2, sy2, 6, i % 2 === 0 ? '#6ef7ff' : '#d48aff', sa * 0.65);
        }
        break;
      }

      case 'cloud-observatory': {
        // Rotating nested golden astrolabe rings above observatory terrace
        var ac = isoProject(m, -0.15, -0.15, 4.95);
        ctx.save();
        ctx.translate(ac.x, ac.y);
        ctx.strokeStyle = 'rgba(245,204,110,0.82)';
        ctx.lineWidth = Math.max(1.5, m.tw * 0.075);
        ctx.beginPath();
        ctx.ellipse(0, 0, m.tw * 1.55, m.tw * 0.56, t * 0.34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,228,160,0.62)';
        ctx.beginPath();
        ctx.ellipse(0, 0, m.tw * 1.15, m.tw * 0.45, -t * 0.48 + 0.9, 0, Math.PI * 2);
        ctx.stroke();
        drawGlowOrb(ctx, 0, 0, m.tw * 1.1, '#ffe49e', 0.38);
        ctx.restore();
        break;
      }

      case 'greenhouse-rain': {
        // Gentle diagonal rain outside glass conservatory
        if (!suppressPrecip) {
          drawRain(ctx, m.w, m.h, t, particles, 0.24);
        }
        // Pulsing warm tea-table halo inside
        var glp = isoProject(m, 0.43, 0.43, 1.32);
        drawGlowOrb(ctx, glp.x, glp.y, m.tw * (3.1 + 0.2 * Math.sin(t * 2.1)), '#ffbe55', 0.22);
        break;
      }
    }
  }

  function drawRain(ctx, w, h, t, particles, alpha) {
    ctx.save();
    ctx.strokeStyle = 'rgba(195,225,255,' + alpha + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var rx = ((p.x + t * 0.14) % 1.1 + 1.1) % 1.1 - 0.05;
      var ry = ((p.y + t * (0.85 + p.vy * 8)) % 1.1 + 1.1) % 1.1 - 0.05;
      var x0 = rx * w;
      var y0 = ry * h;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - 5, y0 + 18);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowOverlay(ctx, w, h, t, particles) {
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var sx = ((p.x + Math.sin(t * 0.68 + p.phase) * 0.024 + t * 0.007) % 1 + 1) % 1;
      var sy = ((p.y + t * (p.vy * 0.8 + 0.015)) % 1 + 1) % 1;
      var r = Math.max(1.2, p.size * 0.85);
      ctx.fillStyle = 'rgba(242,248,255,' + clamp(0.4 + p.size * 0.1, 0.25, 0.78).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(sx * w, sy * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAutumnLeaves(ctx, w, h, t, particles) {
    var colors = ['#e69d45', '#d97236', '#f2be5c', '#c95638'];
    ctx.save();
    var count = Math.min(28, particles.length);
    for (var i = 0; i < count; i++) {
      var p = particles[i];
      var lx = ((p.x + Math.sin(t * 0.9 + p.phase) * 0.045 + t * (0.018 + p.vx * 0.3)) % 1.08 + 1.08) % 1.08 - 0.04;
      var ly = ((p.y + t * (0.032 + p.vy * 0.45)) % 1.08 + 1.08) % 1.08 - 0.04;
      ctx.save();
      ctx.translate(lx * w, ly * h);
      ctx.rotate(t * (0.8 + (i % 3) * 0.35) + p.phase);
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.72;
      ctx.fillRect(-3.2, -1.8, 6.4, 3.6);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFogOverlay(ctx, w, h, t) {
    ctx.save();
    var bands = [
      { y: 0.34, h: 0.28, a: 0.14, speed: 0.012 },
      { y: 0.56, h: 0.32, a: 0.19, speed: -0.009 },
      { y: 0.78, h: 0.28, a: 0.22, speed: 0.007 }
    ];
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i];
      var cy = h * b.y + Math.sin(t * 0.22 + i * 2.1) * h * 0.025;
      var bh = h * b.h;
      var g = ctx.createLinearGradient(0, cy - bh * 0.5, 0, cy + bh * 0.5);
      g.addColorStop(0, 'rgba(206,216,228,0)');
      g.addColorStop(0.5, 'rgba(206,216,228,' + b.a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(206,216,228,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, cy - bh * 0.5, w, bh);
    }
    var drift = (Math.sin(t * 0.11) * 0.08 + 0.5) * w;
    var rg = ctx.createRadialGradient(drift, h * 0.72, w * 0.05, drift, h * 0.72, w * 0.55);
    rg.addColorStop(0, 'rgba(218,226,236,0.12)');
    rg.addColorStop(1, 'rgba(218,226,236,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawSeasonTint(ctx, w, h, season, tod) {
    var nightScale = tod === 'night' ? 0.65 : 1;
    var g = ctx.createLinearGradient(0, 0, 0, h);
    if (season === 'spring') {
      g.addColorStop(0, 'rgba(255,222,235,' + (0.055 * nightScale).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(168,232,196,' + (0.04 * nightScale).toFixed(3) + ')');
    } else if (season === 'summer') {
      g.addColorStop(0, 'rgba(255,214,136,' + (0.065 * nightScale).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,196,120,0)');
    } else if (season === 'autumn') {
      g.addColorStop(0, 'rgba(195,112,56,' + (0.035 * nightScale).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(232,146,68,' + (0.085 * nightScale).toFixed(3) + ')');
    } else if (season === 'winter') {
      g.addColorStop(0, 'rgba(162,204,255,' + (0.085 * nightScale).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(210,230,255,' + (0.045 * nightScale).toFixed(3) + ')');
    } else {
      return;
    }
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawWeatherOverlay(ctx, w, h, t, particles, season, weatherOverride) {
    var weather = resolveWeather(weatherOverride, season);
    if (weather === 'clear') return;

    if (weather === 'snow') {
      drawSnowOverlay(ctx, w, h, t, particles);
    } else if (weather === 'rain') {
      drawRain(ctx, w, h, t, particles, 0.27);
    } else if (weather === 'fog') {
      drawFogOverlay(ctx, w, h, t);
    }

    if (season === 'autumn' && weather !== 'snow') {
      drawAutumnLeaves(ctx, w, h, t, particles);
    }
  }

  function drawShootingStar(ctx, w, h, tod, t, worldId) {
    if (tod !== 'night' || worldId === 'coral-reef' || worldId === 'crystal-cavern') return;
    var period = 26;
    var activeDur = 1.05;
    var cycle = Math.floor(t / period);
    var phase = t - cycle * period;
    if (phase < 0 || phase > activeDur) return;

    var p = phase / activeDur;
    var seed = Math.sin(cycle * 91.7 + 17.3) * 43758.5453;
    var frac = seed - Math.floor(seed);
    var startX = w * (0.14 + frac * 0.56);
    var startY = h * (0.06 + ((frac * 3.7) % 1) * 0.22);
    var travel = Math.min(w, h) * 0.34;
    var dx = travel * 0.92;
    var dy = travel * 0.38;

    var headX = startX + dx * p;
    var headY = startY + dy * p;
    var tailLen = 0.28 + 0.14 * Math.sin(p * Math.PI);
    var tailX = headX - dx * tailLen;
    var tailY = headY - dy * tailLen;
    var fade = Math.sin(p * Math.PI);

    ctx.save();
    var grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
    grad.addColorStop(0, 'rgba(255,250,232,0)');
    grad.addColorStop(0.7, 'rgba(255,248,225,' + (0.42 * fade).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(255,255,248,' + (0.92 * fade).toFixed(3) + ')');
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1.4, w * 0.0016);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    drawGlowOrb(ctx, headX, headY, Math.max(5, w * 0.009), '#fff6d6', 0.55 * fade);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Pre-baked Static Diorama Cache (LRU, max 6 canvases)
  // ---------------------------------------------------------------------------
  var staticCache = new Map();
  var MAX_CACHE = 6;

  function bakeDiorama(worldId, tod, w, h, dpr) {
    var safeDpr = dpr > 0 ? dpr : 1;
    var dprKey = Math.round(safeDpr * 100) / 100;
    var key = worldId + ':' + tod + ':' + w + 'x' + h + '@' + dprKey;
    if (staticCache.has(key)) {
      var hit = staticCache.get(key);
      // Refresh LRU order
      staticCache.delete(key);
      staticCache.set(key, hit);
      return hit;
    }
    var off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w * safeDpr));
    off.height = Math.max(1, Math.round(h * safeDpr));
    var octx = off.getContext('2d');
    octx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
    var cfg = WORLD_CONFIGS[worldId] || { scale: 0.95, oyFactor: 0.58, shadowColor: '#000000' };
    var m = computeMetrics(w, h, cfg.scale);
    m.oy = h * cfg.oyFactor;

    // Soft floating drop shadow beneath diorama island
    var sg = octx.createRadialGradient(m.ox, m.oy + m.th * 5.2, m.tw * 0.5, m.ox, m.oy + m.th * 5.2, m.tw * 6.8);
    sg.addColorStop(0, rgba(cfg.shadowColor, 0.42));
    sg.addColorStop(1, rgba(cfg.shadowColor, 0));
    octx.fillStyle = sg;
    octx.beginPath();
    octx.ellipse(m.ox, m.oy + m.th * 5.2, m.tw * 6.8, m.th * 4.2, 0, 0, Math.PI * 2);
    octx.fill();

    var sb = createSceneBuilder(tod);
    buildWorld(worldId, sb);
    sb.flush(octx, m);

    while (staticCache.size >= MAX_CACHE) {
      var oldest = staticCache.keys().next().value;
      var evicted = staticCache.get(oldest);
      staticCache.delete(oldest);
      if (evicted) {
        evicted.width = 0;
        evicted.height = 0;
      }
    }
    staticCache.set(key, off);
    return off;
  }

  function createParticles(worldId, count) {
    var rng = createRng(hashString(worldId + '-fx'));
    var arr = [];
    for (var i = 0; i < count; i++) {
      arr.push({
        x: rng(),
        y: rng(),
        vx: 0.015 + rng() * 0.025,
        vy: 0.03 + rng() * 0.06,
        size: 1.8 + rng() * 2.6,
        phase: rng() * Math.PI * 2
      });
    }
    return arr;
  }

  function createStars(count) {
    var rng = createRng(987654321);
    var arr = [];
    for (var i = 0; i < count; i++) {
      arr.push({
        x: rng(),
        y: rng() * 0.72,
        size: rng() > 0.85 ? 2.4 : 1.5,
        alpha: 0.4 + rng() * 0.6,
        speed: 0.8 + rng() * 2.2,
        phase: rng() * Math.PI * 2
      });
    }
    return arr;
  }

  // ---------------------------------------------------------------------------
  // Renderer Factory
  // ---------------------------------------------------------------------------
  function createRenderer(canvas, options) {
    options = options || {};
    var ctx = canvas.getContext('2d', { alpha: false });
    var state = {
      worldId: WORLD_IDS.indexOf(options.worldId) >= 0 ? options.worldId : WORLD_IDS[0],
      timeOfDay: options.timeOfDay || 'night',
      season: options.season || 'auto',
      weatherOverride: options.weatherOverride || 'auto',
      brightness: options.brightness != null ? clamp(options.brightness, 20, 100) : 100,
      oledOrbit: options.oledOrbit !== false
    };

    var stars = createStars(72);
    var weatherParticles = createParticles('weather-overlay', 58);
    var particleMap = {};
    var rafId = 0;
    var running = false;
    var destroyed = false;
    var startTime = performance.now();
    var orbitOffset = { x: 0, y: 0 };
    var width = 1280;
    var height = 720;
    var dpr = 1;

    function getParticles(wid) {
      if (!particleMap[wid]) {
        var cnt = (wid === 'night-rain-train' || wid === 'greenhouse-rain') ? 56 : 38;
        particleMap[wid] = createParticles(wid, cnt);
      }
      return particleMap[wid];
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(320, Math.round(rect.width || canvas.clientWidth || root.innerWidth || 1280));
      var h = Math.max(180, Math.round(rect.height || canvas.clientHeight || root.innerHeight || 720));
      var maxDpr = w >= 2560 ? 1.5 : 2;
      dpr = Math.min(root.devicePixelRatio || 1, maxDpr);
      width = w;
      height = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function renderFrame(now) {
      var t = (now - startTime) * 0.001;
      var tod = resolveTimeOfDay(state.timeOfDay);

      // Ultra-slow sinusoidal OLED Pixel Orbit (±14px X, ±10px Y)
      if (state.oledOrbit) {
        orbitOffset.x = Math.sin(t * 0.031) * 14;
        orbitOffset.y = Math.sin(t * 0.047 + 1.1) * 10;
      } else {
        orbitOffset.x += (0 - orbitOffset.x) * 0.05;
        orbitOffset.y += (0 - orbitOffset.y) * 0.05;
      }

      // Layer 1: Atmospheric sky + rare night shooting star
      drawSky(ctx, width, height, state.worldId, tod, t, stars);
      drawShootingStar(ctx, width, height, tod, t, state.worldId);

      // Layer 2: Pre-baked static diorama shifted by OLED orbit
      var staticCanvas = bakeDiorama(state.worldId, tod, Math.round(width), Math.round(height), dpr);
      ctx.drawImage(staticCanvas, orbitOffset.x, orbitOffset.y, width, height);

      // Layer 3: Dynamic 60fps animated entities & particles aligned to orbit
      var season = resolveSeason(state.season);
      var suppressPrecip = state.weatherOverride === 'clear';
      var cfg = WORLD_CONFIGS[state.worldId] || { scale: 0.95, oyFactor: 0.58 };
      var m = computeMetrics(width, height, cfg.scale);
      m.ox += orbitOffset.x;
      m.oy = height * cfg.oyFactor + orbitOffset.y;
      drawDynamicWorldFX(ctx, m, state.worldId, tod, t, getParticles(state.worldId), suppressPrecip);

      // Layer 4: Seasonal atmospheric tint & weather overlay particles
      drawSeasonTint(ctx, width, height, season, tod);
      drawWeatherOverlay(ctx, width, height, t, weatherParticles, season, state.weatherOverride);

      // Subtle cozy edge vignette
      var vg = ctx.createRadialGradient(width * 0.5, height * 0.5, Math.min(width, height) * 0.38, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(6,8,16,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);

      // Warm nightlight dimming overlay (brightness 20-100%)
      if (state.brightness < 100) {
        var dim = (100 - state.brightness) / 100;
        ctx.fillStyle = 'rgba(18,12,8,' + (dim * 0.82).toFixed(3) + ')';
        ctx.fillRect(0, 0, width, height);
      }
    }

    function loop(now) {
      if (!running || destroyed) return;
      renderFrame(now);
      rafId = root.requestAnimationFrame(loop);
    }

    resize();

    return {
      start: function () {
        if (running || destroyed) return;
        running = true;
        rafId = root.requestAnimationFrame(loop);
      },
      stop: function () {
        running = false;
        if (rafId) {
          root.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      destroy: function () {
        this.stop();
        destroyed = true;
        particleMap = {};
      },
      resize: resize,
      setState: function (partial) {
        if (!partial || typeof partial !== 'object') return;
        if (partial.worldId && WORLD_IDS.indexOf(partial.worldId) >= 0) {
          state.worldId = partial.worldId;
        }
        if (partial.timeOfDay) {
          state.timeOfDay = partial.timeOfDay;
        }
        if (partial.season) {
          state.season = partial.season;
        }
        if (partial.weatherOverride) {
          state.weatherOverride = partial.weatherOverride;
        }
        if (partial.brightness != null) {
          state.brightness = clamp(Number(partial.brightness), 20, 100);
        }
        if (partial.oledOrbit != null) {
          state.oledOrbit = !!partial.oledOrbit;
        }
        if (!running && !destroyed) {
          renderFrame(performance.now());
        }
      },
      getOrbitOffset: function () {
        return { x: orbitOffset.x, y: orbitOffset.y };
      },
      getSupportedWorldIds: function () {
        return WORLD_IDS.slice();
      }
    };
  }

  /**
   * Renders one crisp static + subtle glow thumbnail frame onto a small card canvas.
   */
  function renderThumbnail(canvas, worldId, timeOfDay) {
    if (!canvas) return;
    var wid = WORLD_IDS.indexOf(worldId) >= 0 ? worldId : WORLD_IDS[0];
    var tod = resolveTimeOfDay(timeOfDay || 'night');
    var w = canvas.width || 320;
    var h = canvas.height || 180;
    var ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    var stars = createStars(32);
    drawSky(ctx, w, h, wid, tod, 2.4, stars);

    var cfg = WORLD_CONFIGS[wid] || { scale: 0.95, oyFactor: 0.58, shadowColor: '#000000' };
    var m = computeMetrics(w, h, cfg.scale * 1.02);
    m.oy = h * (cfg.oyFactor + 0.02);

    var sb = createSceneBuilder(tod);
    buildWorld(wid, sb);
    sb.flush(ctx, m);

    drawDynamicWorldFX(ctx, m, wid, tod, 2.4, createParticles(wid, 16));
  }

  root.CozyVoxelEngine = {
    WORLD_IDS: WORLD_IDS,
    createRenderer: createRenderer,
    renderThumbnail: renderThumbnail
  };
})(typeof window !== 'undefined' ? window : globalThis);
