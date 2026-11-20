'use strict';

/**
 * A bzip2 decoder (Node has gunzip but no bunzip2, and the ETL adds no dependency). Tatoeba's exports are .bz2 and
 * jpn_indices is a .tar.bz2. Handles several blocks and concatenated streams, and checks every block's CRC and the
 * stream's combined CRC, so a damaged download fails loudly instead of giving short data.
 */

const BLOCK_MAGIC_HI = 0x314159;
const BLOCK_MAGIC_LO = 0x265359;
const END_MAGIC_HI = 0x177245;
const END_MAGIC_LO = 0x385090;
const MAX_CODE_LENGTH = 20;
const GROUP_SIZE = 50;

/** The CRC bzip2 uses: CRC-32 with polynomial 0x04c11db7, most significant bit first. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i << 24;
    for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    table[i] = c >>> 0;
  }
  return table;
})();

class BitReader {
  constructor(buffer, offset) {
    this.buffer = buffer;
    this.pos = offset;
    this.bits = 0;
    this.count = 0;
  }

  /** The next n bits (n <= 24), most significant first. */
  read(n) {
    while (this.count < n) {
      if (this.pos >= this.buffer.length) throw new Error('bzip2: unexpected end of data');
      this.bits = ((this.bits << 8) | this.buffer[this.pos++]) >>> 0;
      this.count += 8;
    }
    this.count -= n;
    return (this.bits >>> this.count) & ((1 << n) - 1);
  }

  bit() {
    return this.read(1);
  }

  /** Drops the bits left in the current byte (streams end on a byte boundary). */
  alignToByte() {
    this.count -= this.count % 8;
  }
}

/** Decoding tables for one Huffman code: `limit`, `base` and `perm` as in the reference decoder. */
function buildHuffman(lengths, alphaSize) {
  let minLen = 32;
  let maxLen = 0;
  for (let i = 0; i < alphaSize; i++) {
    if (lengths[i] > maxLen) maxLen = lengths[i];
    if (lengths[i] < minLen) minLen = lengths[i];
  }
  const perm = new Int32Array(alphaSize);
  let pp = 0;
  for (let len = minLen; len <= maxLen; len++) {
    for (let i = 0; i < alphaSize; i++) if (lengths[i] === len) perm[pp++] = i;
  }
  const base = new Int32Array(MAX_CODE_LENGTH + 2);
  for (let i = 0; i < alphaSize; i++) base[lengths[i] + 1]++;
  for (let i = 1; i < base.length; i++) base[i] += base[i - 1];
  const limit = new Int32Array(MAX_CODE_LENGTH + 1).fill(-1);
  let vec = 0;
  for (let len = minLen; len <= maxLen; len++) {
    vec += base[len + 1] - base[len];
    limit[len] = vec - 1;
    vec <<= 1;
  }
  for (let len = minLen + 1; len <= maxLen; len++) base[len] = ((limit[len - 1] + 1) << 1) - base[len];
  return { minLen, maxLen, limit, base, perm };
}

function readBlock(reader, blockSizeMax) {
  const storedCrc = ((reader.read(16) << 16) | reader.read(16)) >>> 0;
  if (reader.bit()) throw new Error('bzip2: randomised blocks are not supported');
  const origPtr = reader.read(24);

  // Which byte values occur in the block.
  const usedGroups = reader.read(16);
  const seqToUnseq = [];
  for (let i = 0; i < 16; i++) {
    if (usedGroups & (0x8000 >> i)) {
      const used = reader.read(16);
      for (let j = 0; j < 16; j++) if (used & (0x8000 >> j)) seqToUnseq.push(i * 16 + j);
    }
  }
  if (seqToUnseq.length === 0) throw new Error('bzip2: empty symbol map');
  const alphaSize = seqToUnseq.length + 2;

  // The Huffman tables, and which one codes each group of 50 symbols (selectors, move-to-front coded).
  const groupCount = reader.read(3);
  if (groupCount < 2 || groupCount > 6) throw new Error('bzip2: bad table count');
  const selectorCount = reader.read(15);
  if (selectorCount < 1) throw new Error('bzip2: no selectors');
  const mtfGroups = [0, 1, 2, 3, 4, 5].slice(0, groupCount);
  const selectors = new Uint8Array(selectorCount);
  for (let i = 0; i < selectorCount; i++) {
    let j = 0;
    while (reader.bit()) {
      j++;
      if (j >= groupCount) throw new Error('bzip2: bad selector');
    }
    const [value] = mtfGroups.splice(j, 1);
    mtfGroups.unshift(value);
    selectors[i] = value;
  }
  const tables = [];
  for (let t = 0; t < groupCount; t++) {
    const lengths = new Uint8Array(alphaSize);
    let current = reader.read(5);
    for (let i = 0; i < alphaSize; i++) {
      for (;;) {
        if (current < 1 || current > MAX_CODE_LENGTH) throw new Error('bzip2: bad code length');
        if (!reader.bit()) break;
        current += reader.bit() ? -1 : 1;
      }
      lengths[i] = current;
    }
    tables.push(buildHuffman(lengths, alphaSize));
  }

  // The symbols: run lengths of the front byte (RUNA / RUNB), move-to-front positions, end of block.
  const endOfBlock = alphaSize - 1;
  const mtf = Uint8Array.from({ length: 256 }, (_, i) => i);
  const tt = new Uint32Array(blockSizeMax);
  const counts = new Int32Array(256);
  let length = 0;
  let selectorIndex = 0;
  let groupLeft = 0;
  let table = tables[0];
  let runLength = 0;
  let runWeight = 1;
  for (;;) {
    if (groupLeft === 0) {
      if (selectorIndex >= selectorCount) throw new Error('bzip2: ran out of selectors');
      table = tables[selectors[selectorIndex++]];
      groupLeft = GROUP_SIZE;
    }
    groupLeft--;
    let len = table.minLen;
    let code = reader.read(len);
    while (len <= table.maxLen && code > table.limit[len]) {
      len++;
      if (len > table.maxLen) throw new Error('bzip2: bad Huffman code');
      code = (code << 1) | reader.bit();
    }
    if (len > table.maxLen) throw new Error('bzip2: bad Huffman code');
    const symbol = table.perm[code - table.base[len]];
    if (symbol === undefined) throw new Error('bzip2: bad Huffman code');

    if (symbol <= 1) {
      runLength += runWeight << symbol;
      runWeight <<= 1;
      continue;
    }
    if (runLength > 0) {
      const byte = seqToUnseq[mtf[0]];
      if (length + runLength > blockSizeMax) throw new Error('bzip2: block overflow');
      counts[byte] += runLength;
      tt.fill(byte, length, length + runLength);
      length += runLength;
      runLength = 0;
      runWeight = 1;
    }
    if (symbol === endOfBlock) break;
    const position = symbol - 1;
    const front = mtf[position];
    mtf.copyWithin(1, 0, position);
    mtf[0] = front;
    const byte = seqToUnseq[front];
    if (length >= blockSizeMax) throw new Error('bzip2: block overflow');
    counts[byte]++;
    tt[length++] = byte;
  }
  if (origPtr >= length) throw new Error('bzip2: bad block start');

  // Undo the Burrows-Wheeler transform.
  const starts = new Int32Array(256);
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    starts[i] = sum;
    sum += counts[i];
  }
  for (let i = 0; i < length; i++) {
    const byte = tt[i] & 0xff;
    tt[starts[byte]++] |= i << 8;
  }

  // Undo the first run-length step (four equal bytes, then a count of further copies), checking the CRC as we go.
  let out = Buffer.allocUnsafe(length + (length >> 2) + 8);
  let outLength = 0;
  let crc = 0xffffffff;
  let position = tt[origPtr] >>> 8;
  let previous = -1;
  let same = 0;
  const push = (byte) => {
    if (outLength >= out.length) {
      const grown = Buffer.allocUnsafe(out.length * 2);
      out.copy(grown, 0, 0, outLength);
      out = grown;
    }
    out[outLength++] = byte;
    crc = ((crc << 8) ^ CRC_TABLE[(crc >>> 24) ^ byte]) >>> 0;
  };
  for (let i = 0; i < length; i++) {
    position = tt[position];
    const byte = position & 0xff;
    position >>>= 8;
    if (same === 4) {
      for (let k = 0; k < byte; k++) push(previous);
      same = 0;
      previous = -1;
      continue;
    }
    if (byte === previous) same++;
    else {
      previous = byte;
      same = 1;
    }
    push(byte);
  }
  crc = (~crc) >>> 0;
  if (crc !== storedCrc) throw new Error('bzip2: block CRC mismatch (damaged data)');
  return { data: out.subarray(0, outLength), crc };
}

/** Decompresses a whole .bz2 buffer (one or more streams) into one Buffer. */
function bunzip2(buffer) {
  if (!buffer || buffer.length === 0) throw new Error('bzip2: empty input');
  const chunks = [];
  let offset = 0;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0x42 || buffer[offset + 1] !== 0x5a || buffer[offset + 2] !== 0x68) {
      if (chunks.length > 0 && buffer.subarray(offset).every((b) => b === 0)) break; // padding
      throw new Error('bzip2: not a bzip2 stream');
    }
    const level = buffer[offset + 3] - 0x30;
    if (level < 1 || level > 9) throw new Error('bzip2: bad block size');
    const reader = new BitReader(buffer, offset + 4);
    let combined = 0;
    for (;;) {
      const hi = reader.read(24);
      const lo = reader.read(24);
      if (hi === BLOCK_MAGIC_HI && lo === BLOCK_MAGIC_LO) {
        const { data, crc } = readBlock(reader, level * 100000);
        combined = (((combined << 1) | (combined >>> 31)) ^ crc) >>> 0;
        chunks.push(data);
      } else if (hi === END_MAGIC_HI && lo === END_MAGIC_LO) {
        const storedCombined = ((reader.read(16) << 16) | reader.read(16)) >>> 0;
        if (storedCombined !== combined) throw new Error('bzip2: stream CRC mismatch (damaged data)');
        reader.alignToByte();
        break;
      } else {
        throw new Error('bzip2: bad block header');
      }
    }
    offset = reader.pos - reader.count / 8;
  }
  return Buffer.concat(chunks);
}

/** The files of a (uncompressed) tar archive: { name -> Buffer }. Regular files only. */
function untar(buffer) {
  const files = {};
  let offset = 0;
  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const name = header.toString('utf8', 0, 100).replace(/\0.*$/s, '');
    const size = parseInt(header.toString('ascii', 124, 136).replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 0x30);
    offset += 512;
    if (type === '0' || type === '\0') files[name] = buffer.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;
  }
  return files;
}

module.exports = { bunzip2, untar };
