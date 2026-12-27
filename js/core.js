/*
 * Random Team - core logic (no DOM).
 *
 *  - draw():   random secret pairing (a derangement: everyone gives to exactly one other person,
 *              everyone receives from exactly one other person, nobody draws themself).
 *  - drawTeams(): random teams of about the same size.
 *  - encode(): / decode(): reversible, fixed-length obfuscation of a name, used for the QR/link mode.
 *
 * Works as a classic browser script (exposes window.RandomTeam) and as a CommonJS module (tests).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.RandomTeam = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('A secure random number generator (crypto.getRandomValues) is required.');
  }

  // ---------------------------------------------------------------------------
  // Randomness
  // ---------------------------------------------------------------------------

  /** Uniform random integer in [0, n), without modulo bias. */
  function randomInt(n) {
    if (!(n > 0) || n > 0x100000000) throw new RangeError('randomInt: bad range ' + n);
    var limit = 0x100000000 - (0x100000000 % n); // largest multiple of n that fits in 2^32
    var buf = new Uint32Array(1);
    var x;
    do {
      cryptoObj.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return x % n;
  }

  /** Fisher-Yates shuffle (in place), returns the array. */
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = randomInt(i + 1);
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function range(n) {
    var a = new Array(n);
    for (var i = 0; i < n; i++) a[i] = i;
    return a;
  }

  /**
   * Uniformly random derangement of 0..n-1: result[i] is the index of the person i is paired with.
   * Rejection sampling: shuffle until nobody is mapped to themself (on average ~2.7 tries).
   * Mutual pairs (A->B and B->A) are allowed, they simply happen at random.
   */
  function derangement(n) {
    if (n < 2) throw new RangeError('At least 2 people are needed.');
    for (;;) {
      var p = shuffle(range(n));
      var ok = true;
      for (var i = 0; i < n; i++) {
        if (p[i] === i) { ok = false; break; }
      }
      if (ok) return p;
    }
  }

  /**
   * Random single loop of 0..n-1 (A->B->C->...->A). Never produces mutual pairs (when n > 2)
   * or small closed groups. Optional alternative to the default derangement.
   */
  function singleLoop(n) {
    if (n < 2) throw new RangeError('At least 2 people are needed.');
    var order = shuffle(range(n));
    var p = new Array(n);
    for (var i = 0; i < n; i++) p[order[i]] = order[(i + 1) % n];
    return p;
  }

  /**
   * Draw pairs for a list of names.
   * @param {string[]} names
   * @param {'any'|'loop'} [mode='any']
   * @returns {number[]} targets: targets[i] is the index (in names) of the person names[i] is paired with.
   */
  function draw(names, mode) {
    var n = names.length;
    return mode === 'loop' ? singleLoop(n) : derangement(n);
  }

  // ---------------------------------------------------------------------------
  // Teams
  // ---------------------------------------------------------------------------

  var MIN_TEAM_SIZE = 2;
  var MAX_TEAM_SIZE = 20; // keeps the QR code of a team link readable

  /**
   * How to split n people in teams of about `size`: at least 2 teams, every team has size-1, size or size+1
   * members (never fewer than 2), and team sizes differ by at most 1. Among the valid splits, takes the one
   * with the largest share of teams at exactly `size`, then the one with the most teams.
   * @returns {number[]|null} the size of each team, largest first; null if there is no valid split.
   */
  function teamSizes(n, size) {
    var best = null;
    var bestExact = -1;
    for (var k = 2; k * MIN_TEAM_SIZE <= n; k++) {
      var low = Math.floor(n / k);
      var larger = n % k; // this many teams get one more member
      var high = larger ? low + 1 : low;
      if (low < size - 1 || high > size + 1) continue;
      var exact = (low === size ? k - larger : high === size ? larger : 0) / k;
      if (exact >= bestExact) {
        bestExact = exact;
        best = [];
        for (var i = 0; i < k; i++) best.push(i < larger ? low + 1 : low);
      }
    }
    return best;
  }

  /** Team sizes the operator can choose for n people. */
  function teamSizeChoices(n) {
    var out = [];
    for (var s = MIN_TEAM_SIZE; s <= MAX_TEAM_SIZE; s++) if (teamSizes(n, s)) out.push(s);
    return out;
  }

  /** Random teams: arrays of indices in 0..n-1 (sorted, so the order says nothing about the draw). */
  function drawTeams(n, size) {
    var sizes = teamSizes(n, size);
    if (!sizes) throw new RangeError('No valid teams of ' + size + ' for ' + n + ' people.');
    var order = shuffle(range(n));
    var from = 0;
    return sizes.map(function (len) {
      var team = order.slice(from, from + len).sort(function (a, b) { return a - b; });
      from += len;
      return team;
    });
  }

  // ---------------------------------------------------------------------------
  // Names
  // ---------------------------------------------------------------------------

  var encoder = new TextEncoder();
  var decoderFatal = new TextDecoder('utf-8', { fatal: true });

  /** Max UTF-8 bytes of a name, so it fits in the fixed-size code. */
  var MAX_NAME_BYTES = 42;

  function cleanName(s) {
    return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
  }

  function nameKey(s) {
    return cleanName(s).toLocaleLowerCase();
  }

  function nameBytes(s) {
    return encoder.encode(cleanName(s)).length;
  }

  // ---------------------------------------------------------------------------
  // Codec (obfuscation, NOT encryption)
  // ---------------------------------------------------------------------------
  //
  // Layout of the 48 raw bytes (-> always 64 base64url characters):
  //
  //   [ nonce: 4 ][ len: 1 ][ name: len bytes | random padding up to 42 ][ check: 1 ]
  //                \_______________ XOR-ed with a keystream seeded by the nonce ________/
  //
  //  - fixed length: the code length never depends on the name length;
  //  - random nonce + random padding: the same name gives a different code every time;
  //  - check byte: detects mistyped / truncated / tampered codes.
  //
  // Anyone who reads this source can decode a code: the goal is only that the name cannot be
  // read at a glance (on screen, in a QR code or in a URL).
  //
  // Decoding is deterministic: a code depends only on this format, never on the draw, so a code always
  // decodes to the same name. Do NOT change SALT, the layout or the PRNG: links already handed out
  // would stop working (tests/core.test.js has frozen fixtures to catch this).

  var NONCE_BYTES = 4;
  var BLOCK_BYTES = 1 + MAX_NAME_BYTES + 1; // 44
  var CODE_BYTES = NONCE_BYTES + BLOCK_BYTES; // 48
  var CODE_LENGTH = 64; // base64url chars for 48 bytes, no padding
  var SALT = 0x5eC2e7A1;

  /** mulberry32 PRNG -> keystream of `len` bytes. */
  function keystream(seed, len) {
    var a = seed >>> 0;
    var out = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      out[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff;
    }
    return out;
  }

  function checksum(bytes, end) {
    var h = 0x2f;
    for (var i = 0; i < end; i++) h = (Math.imul(h ^ bytes[i], 0x9d) + 7) & 0xff;
    return h;
  }

  function seedOf(nonce) {
    return (((nonce[0] << 24) | (nonce[1] << 16) | (nonce[2] << 8) | nonce[3]) ^ SALT) >>> 0;
  }

  function toBase64Url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /** Encode a name into a fixed-length (64 chars), URL-safe code. */
  function encode(name) {
    var bytes = encoder.encode(cleanName(name));
    if (bytes.length === 0) throw new Error('Empty name.');
    if (bytes.length > MAX_NAME_BYTES) throw new Error('Name too long.');

    var block = new Uint8Array(BLOCK_BYTES);
    cryptoObj.getRandomValues(block); // random padding everywhere, then overwrite the useful part
    block[0] = bytes.length;
    block.set(bytes, 1);
    block[BLOCK_BYTES - 1] = checksum(block, BLOCK_BYTES - 1);

    var nonce = new Uint8Array(NONCE_BYTES);
    cryptoObj.getRandomValues(nonce);
    var ks = keystream(seedOf(nonce), BLOCK_BYTES);

    var out = new Uint8Array(CODE_BYTES);
    out.set(nonce, 0);
    for (var i = 0; i < BLOCK_BYTES; i++) out[NONCE_BYTES + i] = block[i] ^ ks[i];
    return toBase64Url(out);
  }

  /** Decode a code produced by encode(). Throws on any invalid input. */
  function decode(code) {
    var c = String(code || '').trim();
    if (c.length !== CODE_LENGTH || !/^[A-Za-z0-9_-]+$/.test(c)) throw new Error('Invalid code.');
    var raw = fromBase64Url(c);
    if (raw.length !== CODE_BYTES) throw new Error('Invalid code.');

    var nonce = raw.subarray(0, NONCE_BYTES);
    var ks = keystream(seedOf(nonce), BLOCK_BYTES);
    var block = new Uint8Array(BLOCK_BYTES);
    for (var i = 0; i < BLOCK_BYTES; i++) block[i] = raw[NONCE_BYTES + i] ^ ks[i];

    if (block[BLOCK_BYTES - 1] !== checksum(block, BLOCK_BYTES - 1)) throw new Error('Invalid code.');
    var len = block[0];
    if (len < 1 || len > MAX_NAME_BYTES) throw new Error('Invalid code.');
    try {
      return decoderFatal.decode(block.subarray(1, 1 + len));
    } catch (e) {
      throw new Error('Invalid code.');
    }
  }

  // ---------------------------------------------------------------------------
  // Link fragment:  #<code of the drawn name>.<code of the recipient>
  // ---------------------------------------------------------------------------
  // The recipient part only lets the participant page say "Hello <recipient>", so a link sent to the
  // wrong person is noticed. It is optional: older links (code only) still decode the same way.

  function encodeLink(drawnName, recipientName) {
    return encode(drawnName) + (recipientName ? '.' + encode(recipientName) : '');
  }

  /** @returns {{ name: string, recipient: string|null }}  Throws if the drawn-name code is invalid. */
  function decodeLink(fragment) {
    var parts = String(fragment || '').replace(/^#/, '').split('.');
    var name = decode(parts[0]);
    var recipient = null;
    if (parts.length > 1) {
      try { recipient = decode(parts[1]); } catch (e) { recipient = null; } // greeting only: ignore if broken
    }
    return { name: name, recipient: recipient };
  }

  // ---------------------------------------------------------------------------
  // Team link fragment:  #t.<one packed code>
  // ---------------------------------------------------------------------------
  // Same obfuscation as above, but all the texts share one block, which keeps the QR code small:
  //
  //   [ nonce: 4 ][ count: 1 ][ count x ( len: 1, text: len bytes ) | random padding ][ check: 1 ]
  //
  // Texts: recipient, team name, then the teammates. The team name is stored as text (not as positions in
  // the word lists), so the lists can change. As for pairs: do NOT change this format, see the fixtures.

  var TEAM_PREFIX = 't.';

  function teamTexts(link) {
    return [link.recipient, link.team].concat(link.mates).map(function (s) {
      var b = encoder.encode(cleanName(s));
      if (b.length === 0) throw new Error('Empty name.');
      if (b.length > MAX_NAME_BYTES) throw new Error('Name too long.');
      return b;
    });
  }

  /** Bytes needed by the texts of a team link. Pad all the links of a draw to the largest value. */
  function teamLinkBytes(link) {
    return teamTexts(link).reduce(function (sum, b) { return sum + 1 + b.length; }, 1);
  }

  /**
   * @param {{ recipient: string, team: string, mates: string[] }} link
   * @param {number} [padTo] pad the texts to this many bytes, so the length of the link says nothing
   */
  function encodeTeamLink(link, padTo) {
    var texts = teamTexts(link);
    if (texts.length > 255) throw new Error('Too many names.');
    var size = Math.max(teamLinkBytes(link), padTo || 0);
    var block = new Uint8Array(size + 1);
    cryptoObj.getRandomValues(block); // random padding, then overwrite the useful part
    var pos = 0;
    block[pos++] = texts.length;
    texts.forEach(function (b) {
      block[pos++] = b.length;
      block.set(b, pos);
      pos += b.length;
    });
    block[size] = checksum(block, size);

    var out = new Uint8Array(NONCE_BYTES + block.length);
    var nonce = cryptoObj.getRandomValues(new Uint8Array(NONCE_BYTES));
    var ks = keystream(seedOf(nonce), block.length);
    out.set(nonce, 0);
    for (var i = 0; i < block.length; i++) out[NONCE_BYTES + i] = block[i] ^ ks[i];
    return TEAM_PREFIX + toBase64Url(out);
  }

  function isTeamLink(fragment) {
    return String(fragment || '').replace(/^#/, '').indexOf(TEAM_PREFIX) === 0;
  }

  /** @returns {{ recipient: string, team: string, mates: string[] }}  Throws on any invalid input. */
  function decodeTeamLink(fragment) {
    if (!isTeamLink(fragment)) throw new Error('Invalid code.');
    var code = String(fragment).replace(/^#/, '').slice(TEAM_PREFIX.length).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(code) || code.length % 4 === 1) throw new Error('Invalid code.');
    var raw = fromBase64Url(code);
    var size = raw.length - NONCE_BYTES - 1;
    if (size < 1) throw new Error('Invalid code.');
    var ks = keystream(seedOf(raw), size + 1);
    var block = raw.slice(NONCE_BYTES).map(function (b, i) { return b ^ ks[i]; });
    if (block[size] !== checksum(block, size)) throw new Error('Invalid code.');

    var count = block[0];
    var pos = 1;
    var texts = [];
    if (count < 3) throw new Error('Invalid code.'); // recipient, team and at least one teammate
    for (var i = 0; i < count; i++) {
      var len = pos < size ? block[pos++] : 0;
      if (len < 1 || len > MAX_NAME_BYTES || pos + len > size) throw new Error('Invalid code.');
      try {
        texts.push(decoderFatal.decode(block.subarray(pos, pos + len)));
      } catch (e) {
        throw new Error('Invalid code.');
      }
      pos += len;
    }
    return { recipient: texts[0], team: texts[1], mates: texts.slice(2) };
  }

  return {
    randomInt: randomInt,
    shuffle: shuffle,
    derangement: derangement,
    singleLoop: singleLoop,
    draw: draw,
    teamSizes: teamSizes,
    teamSizeChoices: teamSizeChoices,
    drawTeams: drawTeams,
    cleanName: cleanName,
    nameKey: nameKey,
    nameBytes: nameBytes,
    MAX_NAME_BYTES: MAX_NAME_BYTES,
    CODE_LENGTH: CODE_LENGTH,
    encode: encode,
    decode: decode,
    encodeLink: encodeLink,
    decodeLink: decodeLink,
    teamLinkBytes: teamLinkBytes,
    encodeTeamLink: encodeTeamLink,
    isTeamLink: isTeamLink,
    decodeTeamLink: decodeTeamLink
  };
});
