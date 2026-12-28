(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.CozyQR = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  // GF(256) log / antilog tables using primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function polyMul(p, q) {
    const res = new Uint8Array(p.length + q.length - 1);
    for (let i = 0; i < p.length; i += 1) {
      for (let j = 0; j < q.length; j += 1) {
        res[i + j] ^= gfMul(p[i], q[j]);
      }
    }
    return res;
  }

  function getGeneratorPoly(ecLength) {
    let g = new Uint8Array([1]);
    for (let i = 0; i < ecLength; i += 1) {
      g = polyMul(g, new Uint8Array([1, GF_EXP[i]]));
    }
    return g;
  }

  function rsEncode(dataBytes, ecLength) {
    const gen = getGeneratorPoly(ecLength);
    const msg = new Uint8Array(dataBytes.length + ecLength);
    for (let i = 0; i < dataBytes.length; i += 1) {
      msg[i] = dataBytes[i];
    }
    for (let i = 0; i < dataBytes.length; i += 1) {
      const factor = msg[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j += 1) {
          msg[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return msg.slice(dataBytes.length);
  }

  // Version specs for ISO/IEC 18004 Versions 1-6 (Error Correction Levels L and M)
  // Format: [ecPerBlock, dataBlocksArray]
  const VERSION_SPECS = {
    L: {
      1: { ec: 7, blocks: [19], totalData: 19, align: [] },
      2: { ec: 10, blocks: [34], totalData: 34, align: [6, 18] },
      3: { ec: 15, blocks: [55], totalData: 55, align: [6, 22] },
      4: { ec: 20, blocks: [80], totalData: 80, align: [6, 26] },
      5: { ec: 26, blocks: [108], totalData: 108, align: [6, 30] },
      6: { ec: 18, blocks: [68, 68], totalData: 136, align: [6, 34] }
    },
    M: {
      1: { ec: 10, blocks: [16], totalData: 16, align: [] },
      2: { ec: 16, blocks: [28], totalData: 28, align: [6, 18] },
      3: { ec: 26, blocks: [44], totalData: 44, align: [6, 22] },
      4: { ec: 18, blocks: [32, 32], totalData: 64, align: [6, 26] },
      5: { ec: 24, blocks: [43, 43], totalData: 86, align: [6, 30] },
      6: { ec: 16, blocks: [27, 27, 27, 27], totalData: 108, align: [6, 34] }
    }
  };

  // Format indicator bits: L = 01 (1), M = 00 (0)
  const EC_FORMAT_BITS = { L: 1, M: 0 };

  function toUtf8Bytes(str) {
    const s = String(str == null ? '' : str);
    const bytes = [];
    for (let i = 0; i < s.length; i += 1) {
      let code = s.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        const next = s.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
          i += 1;
        }
      }
      if (code <= 0x7f) {
        bytes.push(code);
      } else if (code <= 0x7ff) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code <= 0xffff) {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      }
    }
    return bytes;
  }

  function selectVersion(byteLen, ecLevel) {
    const table = VERSION_SPECS[ecLevel];
    for (let v = 1; v <= 6; v += 1) {
      // Byte mode header for versions 1-9: 4 mode bits + 8 length bits = 12 bits
      const maxDataBytes = table[v].totalData - 2;
      if (byteLen <= maxDataBytes) {
        return v;
      }
    }
    return -1;
  }

  function buildDataCodewords(utf8Bytes, version, ecLevel) {
    const spec = VERSION_SPECS[ecLevel][version];
    const totalBits = spec.totalData * 8;
    const bits = [];

    function pushBits(value, count) {
      for (let i = count - 1; i >= 0; i -= 1) {
        bits.push((value >> i) & 1);
      }
    }

    // Mode indicator: Byte mode (0100)
    pushBits(0x04, 4);
    // Character count indicator (8 bits for versions 1-9 byte mode)
    pushBits(utf8Bytes.length, 8);
    // Data bytes
    for (let i = 0; i < utf8Bytes.length; i += 1) {
      pushBits(utf8Bytes[i], 8);
    }

    // Terminator (up to 4 zero bits)
    const remaining = totalBits - bits.length;
    pushBits(0, Math.min(4, Math.max(0, remaining)));

    // Pad to byte boundary
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }

    // Convert to bytes
    const data = new Uint8Array(spec.totalData);
    let byteCount = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let b = 0; b < 8; b += 1) {
        val = (val << 1) | bits[i + b];
      }
      data[byteCount] = val;
      byteCount += 1;
    }

    // Pad alternating 0xEC and 0x11 codewords
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (byteCount < spec.totalData) {
      data[byteCount] = padBytes[padIdx];
      padIdx ^= 1;
      byteCount += 1;
    }

    return data;
  }

  function interleaveBlocks(dataBytes, version, ecLevel) {
    const spec = VERSION_SPECS[ecLevel][version];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    let maxDataLen = 0;

    for (let i = 0; i < spec.blocks.length; i += 1) {
      const len = spec.blocks[i];
      const block = dataBytes.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(block, spec.ec));
      if (len > maxDataLen) maxDataLen = len;
    }

    const result = [];
    for (let i = 0; i < maxDataLen; i += 1) {
      for (let b = 0; b < dataBlocks.length; b += 1) {
        if (i < dataBlocks[b].length) {
          result.push(dataBlocks[b][i]);
        }
      }
    }
    for (let i = 0; i < spec.ec; i += 1) {
      for (let b = 0; b < ecBlocks.length; b += 1) {
        result.push(ecBlocks[b][i]);
      }
    }

    return result;
  }

  function computeFormatBits(ecLevel, maskId) {
    const data = (EC_FORMAT_BITS[ecLevel] << 3) | maskId;
    let bch = data << 10;
    const poly = 0x537;
    for (let i = 4; i >= 0; i -= 1) {
      if (bch & (1 << (i + 10))) {
        bch ^= poly << i;
      }
    }
    return ((data << 10) | bch) ^ 0x5412;
  }

  function createMatrix(size) {
    const mat = new Array(size);
    for (let r = 0; r < size; r += 1) {
      mat[r] = new Array(size).fill(false);
    }
    return mat;
  }

  function placeFinderPattern(modules, isFunc, row, col) {
    const size = modules.length;
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        modules[r][c] = inOuter && (isBorder || isCenter);
        isFunc[r][c] = true;
      }
    }
  }

  function placeAlignmentPattern(modules, isFunc, centerR, centerC) {
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        const r = centerR + dr;
        const c = centerC + dc;
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        modules[r][c] = dark;
        isFunc[r][c] = true;
      }
    }
  }

  function setupFunctionPatterns(version, ecLevel) {
    const size = version * 4 + 17;
    const modules = createMatrix(size);
    const isFunc = createMatrix(size);

    // Finder patterns at TL, TR, BL
    placeFinderPattern(modules, isFunc, 0, 0);
    placeFinderPattern(modules, isFunc, 0, size - 7);
    placeFinderPattern(modules, isFunc, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i += 1) {
      const dark = i % 2 === 0;
      modules[6][i] = dark;
      isFunc[6][i] = true;
      modules[i][6] = dark;
      isFunc[i][6] = true;
    }

    // Alignment patterns (V2+)
    const alignCoords = VERSION_SPECS[ecLevel][version].align;
    for (let i = 0; i < alignCoords.length; i += 1) {
      for (let j = 0; j < alignCoords.length; j += 1) {
        const r = alignCoords[i];
        const c = alignCoords[j];
        // Skip corners occupied by finder patterns
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) {
          continue;
        }
        placeAlignmentPattern(modules, isFunc, r, c);
      }
    }

    // Reserve format info areas around finders
    for (let i = 0; i <= 8; i += 1) {
      if (i !== 6) {
        isFunc[8][i] = true;
        isFunc[i][8] = true;
      }
    }
    for (let i = 0; i < 8; i += 1) {
      isFunc[8][size - 1 - i] = true;
    }
    for (let i = 0; i < 7; i += 1) {
      isFunc[size - 1 - i][8] = true;
    }

    // Fixed dark module
    modules[size - 8][8] = true;
    isFunc[size - 8][8] = true;

    return { modules: modules, isFunc: isFunc, size: size };
  }

  function placeFormatInfo(modules, ecLevel, maskId) {
    const size = modules.length;
    const formatBits = computeFormatBits(ecLevel, maskId);

    // Copy 1: around top-left finder
    for (let i = 0; i <= 5; i += 1) {
      modules[8][i] = Boolean((formatBits >> i) & 1);
    }
    modules[8][7] = Boolean((formatBits >> 6) & 1);
    modules[8][8] = Boolean((formatBits >> 7) & 1);
    modules[7][8] = Boolean((formatBits >> 8) & 1);
    for (let i = 9; i < 15; i += 1) {
      modules[14 - i][8] = Boolean((formatBits >> i) & 1);
    }

    // Copy 2: bottom-left vertical & top-right horizontal
    for (let i = 0; i <= 6; i += 1) {
      modules[size - 1 - i][8] = Boolean((formatBits >> i) & 1);
    }
    for (let i = 7; i < 15; i += 1) {
      modules[8][size - 15 + i] = Boolean((formatBits >> i) & 1);
    }
    modules[size - 8][8] = true;
  }

  function maskBit(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeDataBits(modules, isFunc, codewords) {
    const size = modules.length;
    const totalBits = codewords.length * 8;
    let bitIdx = 0;
    let up = true;

    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col -= 1; // Skip vertical timing column
      for (let i = 0; i < size; i += 1) {
        const row = up ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc += 1) {
          const c = col - dc;
          if (!isFunc[row][c]) {
            let bit = false;
            if (bitIdx < totalBits) {
              const byteVal = codewords[bitIdx >> 3];
              bit = Boolean((byteVal >> (7 - (bitIdx & 7))) & 1);
              bitIdx += 1;
            }
            modules[row][c] = bit;
          }
        }
      }
      up = !up;
    }
  }

  function cloneMatrix(mat) {
    const out = new Array(mat.length);
    for (let r = 0; r < mat.length; r += 1) {
      out[r] = mat[r].slice();
    }
    return out;
  }

  function calculatePenalty(modules) {
    const size = modules.length;
    let penalty = 0;

    // Rule 1: runs of 5+ same-color modules in rows & columns
    for (let r = 0; r < size; r += 1) {
      let runLen = 1;
      for (let c = 1; c < size; c += 1) {
        if (modules[r][c] === modules[r][c - 1]) {
          runLen += 1;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c += 1) {
      let runLen = 1;
      for (let r = 1; r < size; r += 1) {
        if (modules[r][c] === modules[r - 1][c]) {
          runLen += 1;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks of same color
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: finder-like patterns in rows & columns
    const pat1 = [true, false, true, true, true, false, true, false, false, false, false];
    const pat2 = [false, false, false, false, true, false, true, true, true, false, true];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c <= size - 11; c += 1) {
        let m1 = true;
        let m2 = true;
        for (let k = 0; k < 11; k += 1) {
          if (modules[r][c + k] !== pat1[k]) m1 = false;
          if (modules[r][c + k] !== pat2[k]) m2 = false;
        }
        if (m1 || m2) penalty += 40;
      }
    }
    for (let c = 0; c < size; c += 1) {
      for (let r = 0; r <= size - 11; r += 1) {
        let m1 = true;
        let m2 = true;
        for (let k = 0; k < 11; k += 1) {
          if (modules[r + k][c] !== pat1[k]) m1 = false;
          if (modules[r + k][c] !== pat2[k]) m2 = false;
        }
        if (m1 || m2) penalty += 40;
      }
    }

    // Rule 4: dark module balance
    let darkCount = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (modules[r][c]) darkCount += 1;
      }
    }
    const percent = (darkCount * 100) / (size * size);
    const prev5 = Math.floor(Math.abs(percent - 50) / 5);
    penalty += prev5 * 10;

    return penalty;
  }

  function encodeMatrix(text, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const ecLevel = opts.ecLevel === 'M' ? 'M' : 'L';
    const utf8Bytes = toUtf8Bytes(text);
    const version = selectVersion(utf8Bytes.length, ecLevel);
    if (version < 1) {
      throw new Error('QR_DATA_TOO_LONG: ' + utf8Bytes.length + ' bytes exceeds Version 6 (' + ecLevel + ') capacity');
    }

    const dataCodewords = buildDataCodewords(utf8Bytes, version, ecLevel);
    const finalCodewords = interleaveBlocks(dataCodewords, version, ecLevel);
    const base = setupFunctionPatterns(version, ecLevel);
    placeDataBits(base.modules, base.isFunc, finalCodewords);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestModules = null;

    for (let maskId = 0; maskId < 8; maskId += 1) {
      const candidate = cloneMatrix(base.modules);
      for (let r = 0; r < base.size; r += 1) {
        for (let c = 0; c < base.size; c += 1) {
          if (!base.isFunc[r][c] && maskBit(maskId, r, c)) {
            candidate[r][c] = !candidate[r][c];
          }
        }
      }
      placeFormatInfo(candidate, ecLevel, maskId);
      const score = calculatePenalty(candidate);
      if (score < bestScore) {
        bestScore = score;
        bestMask = maskId;
        bestModules = candidate;
      }
    }

    return {
      size: base.size,
      version: version,
      ecLevel: ecLevel,
      mask: bestMask,
      modules: bestModules
    };
  }

  function escapeAttr(val) {
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderSvg(text, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const dark = typeof opts.dark === 'string' ? opts.dark : '#14110f';
    const light = typeof opts.light === 'string' ? opts.light : '#fffaf0';
    const quietZone = typeof opts.quietZone === 'number' && opts.quietZone >= 0 ? Math.floor(opts.quietZone) : 4;
    const pixelSize = typeof opts.size === 'number' && opts.size > 0 ? Math.round(opts.size) : null;

    const encoded = encodeMatrix(text, opts);
    const totalUnits = encoded.size + quietZone * 2;
    const sizeAttrs = pixelSize ? ' width="' + pixelSize + '" height="' + pixelSize + '"' : '';

    const parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + totalUnits + ' ' + totalUnits + '"' +
        sizeAttrs + ' shape-rendering="crispEdges" role="img" aria-label="QR Code">',
      '<rect width="' + totalUnits + '" height="' + totalUnits + '" fill="' + escapeAttr(light) + '"/>'
    ];

    for (let r = 0; r < encoded.size; r += 1) {
      const row = encoded.modules[r];
      let runStart = -1;
      for (let c = 0; c <= encoded.size; c += 1) {
        const isDark = c < encoded.size ? row[c] : false;
        if (isDark && runStart === -1) {
          runStart = c;
        } else if (!isDark && runStart !== -1) {
          const runWidth = c - runStart;
          parts.push(
            '<rect x="' + (runStart + quietZone) + '" y="' + (r + quietZone) +
              '" width="' + runWidth + '" height="1" fill="' + escapeAttr(dark) + '"/>'
          );
          runStart = -1;
        }
      }
    }

    parts.push('</svg>');
    return parts.join('');
  }

  return {
    encodeMatrix: encodeMatrix,
    renderSvg: renderSvg
  };
});
