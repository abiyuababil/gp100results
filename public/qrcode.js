// Compact self-contained QR Code generator (Byte mode, EC Level M, Versions 1-10)
// Ensures certificates always render a real scannable QR code without external CDN dependencies.
(function (global) {
  'use strict';

  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);
  for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i;
  for (let i = 8; i < 256; i++) {
    EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i;

  function glog(n) {
    if (n < 1) throw new Error('glog(' + n + ')');
    return LOG_TABLE[n];
  }

  function gexp(n) {
    while (n < 0) n += 255;
    while (n >= 256) n -= 255;
    return EXP_TABLE[n];
  }

  class Polynomial {
    constructor(num, shift) {
      let offset = 0;
      while (offset < num.length && num[offset] === 0) offset++;
      this.num = new Array(num.length - offset + shift);
      for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
      for (let i = num.length - offset; i < this.num.length; i++) this.num[i] = 0;
    }
    get(i) { return this.num[i]; }
    getLength() { return this.num.length; }
    multiply(e) {
      const num = new Array(this.getLength() + e.getLength() - 1).fill(0);
      for (let i = 0; i < this.getLength(); i++) {
        for (let j = 0; j < e.getLength(); j++) {
          num[i + j] ^= gexp(glog(this.get(i)) + glog(e.get(j)));
        }
      }
      return new Polynomial(num, 0);
    }
    mod(e) {
      if (this.getLength() - e.getLength() < 0) return this;
      const ratio = glog(this.get(0)) - glog(e.get(0));
      const num = this.num.slice();
      for (let i = 0; i < e.getLength(); i++) {
        num[i] ^= gexp(glog(e.get(i)) + ratio);
      }
      return new Polynomial(num, 0).mod(e);
    }
  }

  // RS Block specs for EC Level M, versions 1..10: [count, totalCount, dataCount]
  const RS_BLOCKS_M = [
    null,
    [[1, 26, 16]],
    [[1, 44, 28]],
    [[1, 70, 44]],
    [[2, 50, 32]],
    [[2, 67, 43]],
    [[4, 43, 27]],
    [[4, 49, 31]],
    [[2, 60, 38], [2, 61, 39]],
    [[3, 58, 36], [2, 59, 37]],
    [[4, 69, 43], [1, 70, 44]]
  ];

  const ALIGN_PATTERNS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50]
  ];

  function getBCHDigit(data) {
    let digit = 0;
    while (data !== 0) {
      digit++;
      data >>>= 1;
    }
    return digit;
  }

  function getBCHTypeInfo(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(0x537) >= 0) {
      d ^= 0x537 << (getBCHDigit(d) - getBCHDigit(0x537));
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function getBCHTypeNumber(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(0x1f25) >= 0) {
      d ^= 0x1f25 << (getBCHDigit(d) - getBCHDigit(0x1f25));
    }
    return (data << 12) | d;
  }

  function getErrorCorrectPolynomial(ecLength) {
    let a = new Polynomial([1], 0);
    for (let i = 0; i < ecLength; i++) {
      a = a.multiply(new Polynomial([1, gexp(i)], 0));
    }
    return a;
  }

  function expandRSBlocks(version) {
    const spec = RS_BLOCKS_M[version];
    const list = [];
    for (const [count, totalCount, dataCount] of spec) {
      for (let i = 0; i < count; i++) {
        list.push({ totalCount, dataCount });
      }
    }
    return list;
  }

  function pickVersion(byteLength) {
    for (let v = 1; v <= 10; v++) {
      const blocks = expandRSBlocks(v);
      const totalDataBytes = blocks.reduce((acc, b) => acc + b.dataCount, 0);
      const headerBits = 4 + (v < 10 ? 8 : 16);
      if (headerBits + byteLength * 8 <= totalDataBytes * 8) {
        return v;
      }
    }
    return 10;
  }

  function encodeData(bytes, version) {
    const blocks = expandRSBlocks(version);
    const totalDataBytes = blocks.reduce((acc, b) => acc + b.dataCount, 0);
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(4, 4); // Byte mode
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalDataBytes * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataBytes.push(byte);
    }

    let padIdx = 0;
    while (dataBytes.length < totalDataBytes) {
      dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
      padIdx++;
    }

    let offset = 0;
    let maxDc = 0;
    let maxEc = 0;
    const dcData = [];
    const ecData = [];

    for (let r = 0; r < blocks.length; r++) {
      const dcCount = blocks[r].dataCount;
      const ecCount = blocks[r].totalCount - dcCount;
      maxDc = Math.max(maxDc, dcCount);
      maxEc = Math.max(maxEc, ecCount);

      const dc = dataBytes.slice(offset, offset + dcCount);
      offset += dcCount;
      dcData.push(dc);

      const rsPoly = getErrorCorrectPolynomial(ecCount);
      const rawPoly = new Polynomial(dc, rsPoly.getLength() - 1);
      const modPoly = rawPoly.mod(rsPoly);
      const ec = new Array(rsPoly.getLength() - 1).fill(0);
      for (let i = 0; i < ec.length; i++) {
        const modIdx = i + modPoly.getLength() - ec.length;
        ec[i] = modIdx >= 0 ? modPoly.get(modIdx) : 0;
      }
      ecData.push(ec);
    }

    const finalBytes = [];
    for (let i = 0; i < maxDc; i++) {
      for (let r = 0; r < blocks.length; r++) {
        if (i < dcData[r].length) finalBytes.push(dcData[r][i]);
      }
    }
    for (let i = 0; i < maxEc; i++) {
      for (let r = 0; r < blocks.length; r++) {
        if (i < ecData[r].length) finalBytes.push(ecData[r][i]);
      }
    }
    return finalBytes;
  }

  function buildMatrix(text) {
    const encoder = new TextEncoder();
    const bytes = Array.from(encoder.encode(String(text)));
    const version = pickVersion(bytes.length);
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Array(size).fill(null));

    function setFinder(row, col) {
      for (let r = -1; r <= 7; r++) {
        if (row + r < 0 || row + r >= size) continue;
        for (let c = -1; c <= 7; c++) {
          if (col + c < 0 || col + c >= size) continue;
          const dark =
            (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
            (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4);
          modules[row + r][col + c] = dark;
        }
      }
    }

    setFinder(0, 0);
    setFinder(size - 7, 0);
    setFinder(0, size - 7);

    // Alignment patterns
    const pos = ALIGN_PATTERNS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const r0 = pos[i];
        const c0 = pos[j];
        if (modules[r0][c0] !== null) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            modules[r0 + r][c0 + c] = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (modules[i][6] === null) modules[i][6] = i % 2 === 0;
      if (modules[6][i] === null) modules[6][i] = i % 2 === 0;
    }

    // Format info (EC Level M = 0, mask pattern 0 -> 0 << 3 | 0 = 0)
    const maskPattern = 0;
    const formatBits = getBCHTypeInfo((0 << 3) | maskPattern);
    for (let i = 0; i < 15; i++) {
      const mod = ((formatBits >> i) & 1) === 1;
      if (i < 6) modules[i][8] = mod;
      else if (i < 8) modules[i + 1][8] = mod;
      else modules[size - 15 + i][8] = mod;

      if (i < 8) modules[8][size - i - 1] = mod;
      else if (i < 9) modules[8][15 - i] = mod;
      else modules[8][14 - i] = mod;
    }
    modules[size - 8][8] = true;

    // Version info for >= 7
    if (version >= 7) {
      const bits = getBCHTypeNumber(version);
      for (let i = 0; i < 18; i++) {
        const mod = ((bits >> i) & 1) === 1;
        modules[Math.floor(i / 3)][(i % 3) + size - 8 - 3] = mod;
        modules[(i % 3) + size - 8 - 3][Math.floor(i / 3)] = mod;
      }
    }

    // Place data bits with mask 0: (row + col) % 2 === 0
    const data = encodeData(bytes, version);
    let inc = -1;
    let row = size - 1;
    let bitIdx = 7;
    let byteIdx = 0;

    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      while (true) {
        for (let c = 0; c < 2; c++) {
          if (modules[row][col - c] === null) {
            let dark = false;
            if (byteIdx < data.length) {
              dark = ((data[byteIdx] >>> bitIdx) & 1) === 1;
            }
            if ((row + (col - c)) % 2 === 0) dark = !dark;
            modules[row][col - c] = dark;
            bitIdx--;
            if (bitIdx === -1) {
              byteIdx++;
              bitIdx = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || row >= size) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }

    return { size, modules };
  }

  function drawQRCode(ctx, text, x, y, pixelSize, fgColor, bgColor) {
    const qr = buildMatrix(text);
    const quiet = 2;
    const totalModules = qr.size + quiet * 2;
    const cell = pixelSize / totalModules;

    ctx.save();
    ctx.fillStyle = bgColor || '#ffffff';
    ctx.fillRect(x, y, pixelSize, pixelSize);

    ctx.fillStyle = fgColor || '#102419';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect(
            Math.floor(x + (c + quiet) * cell),
            Math.floor(y + (r + quiet) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
    ctx.restore();
  }

  global.GP100QR = { drawQRCode };
})(window);
