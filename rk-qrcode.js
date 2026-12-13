/* RK BlogSphere - Local Zero-Dependency ISO/IEC 18004 QR Code Generator */
(() => {
  "use strict";

  // Galois Field GF(256) with primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];

  function rsGeneratorPoly(deg) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < deg; i++) {
      const next = new Uint8Array(poly.length + 1);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const coef = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (coef !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], coef);
        }
      }
    }
    return res;
  }

  // Version table for ECC Level M (1..10): [totalCodewords, ecPerBlock, numBlocks]
  // Using ECC Level M gives high scan reliability & ample capacity up to 213 bytes
  const VERSIONS_M = [
    null,
    [26, 10, 1],   // v1: 21x21, 16 data bytes
    [44, 16, 1],   // v2: 25x25, 28 data bytes
    [70, 26, 1],   // v3: 29x29, 44 data bytes
    [100, 18, 2],  // v4: 33x33, 64 data bytes
    [134, 24, 2],  // v5: 37x37, 86 data bytes
    [172, 16, 4],  // v6: 41x41, 108 data bytes
    [196, 18, 4],  // v7: 45x45, 124 data bytes
    [242, 22, 4],  // v8: 49x49, 154 data bytes
    [292, 22, 5],  // v9: 53x53, 182 data bytes
    [346, 26, 5]   // v10: 57x57, 216 data bytes
  ];

  const ALIGN_POS = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];

  function encodeQRMatrix(text) {
    const bytes = new TextEncoder().encode(String(text || ""));
    let ver = 1;
    while (ver < VERSIONS_M.length) {
      const [tot, ec, blk] = VERSIONS_M[ver];
      const cap = tot - ec * blk;
      const headerBytes = ver >= 10 ? 3 : 2;
      if (bytes.length + headerBytes <= cap) break;
      ver++;
    }
    if (ver >= VERSIONS_M.length) throw new Error("URL too long for QR code.");

    const [totalCW, ecPerBlock, numBlocks] = VERSIONS_M[ver];
    const dataCWCount = totalCW - ecPerBlock * numBlocks;

    // Bit buffer
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    pushBits(0, Math.min(4, dataCWCount * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCW = new Uint8Array(dataCWCount);
    for (let i = 0; i < bits.length / 8; i++) {
      let byteVal = 0;
      for (let b = 0; b < 8; b++) byteVal = (byteVal << 1) | bits[i * 8 + b];
      dataCW[i] = byteVal;
    }
    const padBytes = [0xec, 0x11];
    for (let i = bits.length / 8, p = 0; i < dataCWCount; i++, p ^= 1) {
      dataCW[i] = padBytes[p];
    }

    // Split into blocks & compute Reed-Solomon EC
    const shortBlockLen = Math.floor(dataCWCount / numBlocks);
    const numLongBlocks = dataCWCount % numBlocks;
    const blocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < numBlocks; b++) {
      const len = shortBlockLen + (b >= numBlocks - numLongBlocks ? 1 : 0);
      const slice = dataCW.subarray(offset, offset + len);
      offset += len;
      blocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecPerBlock));
    }

    // Interleave codewords
    const finalCW = [];
    const maxDataLen = shortBlockLen + (numLongBlocks > 0 ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < numBlocks; b++) {
        if (i < blocks[b].length) finalCW.push(blocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) {
        finalCW.push(ecBlocks[b][i]);
      }
    }

    const size = ver * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size)); // 0=empty, 1=dark, -1=light
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r][c] = dark ? 1 : -1;
        isFunc[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(r0 + dr, c0 + dc, inOuter && (inBorder || inInner));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const ap = ALIGN_POS[ver];
    for (let i = 0; i < ap.length; i++) {
      for (let j = 0; j < ap.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
        const r0 = ap[i], c0 = ap[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Reserve format info & dark module
    for (let i = 0; i < 9; i++) {
      if (i !== 6) { setFunc(8, i, false); setFunc(i, 8, false); }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      setFunc(size - 1 - i, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Place data bits with mask 0 ((r + c) % 2 === 0)
    const msgBits = [];
    for (const cw of finalCW) {
      for (let b = 7; b >= 0; b--) msgBits.push((cw >>> b) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!isFunc[r][c]) {
            const rawBit = bitIdx < msgBits.length ? msgBits[bitIdx++] : 0;
            const masked = rawBit ^ (((r + c) % 2 === 0) ? 1 : 0);
            grid[r][c] = masked ? 1 : -1;
          }
        }
      }
      upward = !upward;
    }

    // Format string for ECC Level M (00) + Mask 0 (000) -> BCH + XOR 0x5412 = 0x5412 (0b101010000010010)
    const fmt = 0x5412;
    const fmtCoords1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    const fmtCoords2 = [[size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8],[8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]];
    for (let i = 0; i < 15; i++) {
      const dark = ((fmt >>> (14 - i)) & 1) === 1;
      grid[fmtCoords1[i][0]][fmtCoords1[i][1]] = dark ? 1 : -1;
      grid[fmtCoords2[i][0]][fmtCoords2[i][1]] = dark ? 1 : -1;
    }

    return grid;
  }

  async function toCanvas(canvas, text, opts = {}) {
    if (!canvas) throw new Error("Canvas element missing.");
    const matrix = encodeQRMatrix(text);
    const n = matrix.length;
    const margin = Number.isFinite(opts.margin) ? opts.margin : 2;
    const width = Number(opts.width) || 320;
    const darkColor = opts.color?.dark || "#092653";
    const lightColor = opts.color?.light || "#ffffff";

    canvas.width = width;
    canvas.height = width;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, width, width);

    const totalModules = n + margin * 2;
    const cell = width / totalModules;
    ctx.fillStyle = darkColor;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          ctx.fillRect(
            Math.floor((c + margin) * cell),
            Math.floor((r + margin) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
    return canvas;
  }

  window.RKQRCode = { toCanvas };
})();
