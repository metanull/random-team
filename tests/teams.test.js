'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const RT = require('../js/core.js');
const Words = require('../js/words.js');

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('teamSizes: every split respects the size +/- 1 rule and covers everyone', () => {
  for (let n = 0; n <= 120; n++) {
    for (let size = 2; size <= RT.teamSizeChoices(400).length + 1; size++) {
      const sizes = RT.teamSizes(n, size);
      if (!sizes) continue;
      assert.equal(sum(sizes), n);
      assert.ok(sizes.length >= 2);
      for (const s of sizes) assert.ok(s >= 2 && Math.abs(s - size) <= 1, `${n} by ${size}: ${sizes}`);
      assert.ok(sizes[0] - sizes[sizes.length - 1] <= 1, 'balanced');
    }
  }
});

test('teamSizes: expected splits', () => {
  assert.deepEqual(RT.teamSizes(10, 3), [4, 3, 3]);
  assert.deepEqual(RT.teamSizes(14, 4), [4, 4, 3, 3]);
  assert.deepEqual(RT.teamSizes(7, 2), [3, 2, 2]);
  assert.deepEqual(RT.teamSizes(23, 5), [5, 5, 5, 4, 4]);
  assert.deepEqual(RT.teamSizes(12, 4), [4, 4, 4]);
  assert.equal(RT.teamSizes(7, 5), null);
  assert.equal(RT.teamSizes(3, 2), null);
});

test('teamSizeChoices: only sizes that work; always at least one from 4 people', () => {
  assert.deepEqual(RT.teamSizeChoices(3), []);
  assert.deepEqual(RT.teamSizeChoices(4), [2, 3]);
  assert.ok(!RT.teamSizeChoices(17).includes(7)); // 17 = 9 + 8 or 6 + 6 + 5
  for (let n = 4; n <= 200; n++) assert.ok(RT.teamSizeChoices(n).includes(2), String(n));
});

test('drawTeams: everyone is in exactly one team', () => {
  for (let n = 4; n <= 40; n++) {
    for (const size of RT.teamSizeChoices(n)) {
      const teams = RT.drawTeams(n, size);
      assert.deepEqual(teams.map((t) => t.length), RT.teamSizes(n, size));
      assert.deepEqual(teams.flat().sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
    }
  }
  assert.throws(() => RT.drawTeams(7, 5));
});

test('drawTeams: roughly uniform over the 3 ways to split 4 people in 2 teams', () => {
  const counts = [0, 0, 0, 0];
  const N = 9000;
  for (let k = 0; k < N; k++) {
    const team = RT.drawTeams(4, 2).find((t) => t.includes(0));
    counts[team.find((i) => i !== 0)]++;
  }
  for (const c of counts.slice(1)) assert.ok(Math.abs(c - N / 3) < N / 3 * 0.1, 'count ' + c);
});

test('words: 50 distinct nouns and adjectives per language, every name fits in a link', () => {
  for (const list of [Words.nouns, Words.adjectives]) {
    assert.equal(list.length, 50);
    for (const l of [0, 1]) assert.equal(new Set(list.map((w) => w[l])).size, 50);
  }
  for (const n of Words.nouns) {
    for (const a of Words.adjectives) {
      for (const lang of ['en', 'fr']) assert.ok(RT.nameBytes(Words.format(a, n, lang)) <= RT.MAX_NAME_BYTES);
    }
  }
  assert.equal(Words.format(['Cosmic', 'cosmiques'], ['Pandas', 'Pandas'], 'en'), 'The Cosmic Pandas');
  assert.equal(Words.format(['Cosmic', 'cosmiques'], ['Pandas', 'Pandas'], 'fr'), 'Les Pandas cosmiques');
});

test('words: names are unique within a draw, without repeating a word up to 50 teams', () => {
  const names = Words.teamNames(50, 'en', RT.shuffle).map((n) => n.split(' '));
  assert.equal(new Set(names.map((n) => n[1])).size, 50);
  assert.equal(new Set(names.map((n) => n[2])).size, 50);
  assert.equal(new Set(Words.teamNames(500, 'fr', RT.shuffle)).size, 500);
});

const link = { recipient: 'Zoë', team: 'Les Écureuils étincelants', mates: ['Alice', 'José María', '李小龍'] };

test('team link: round trip, same length for a whole draw, varies between calls', () => {
  const small = { recipient: 'Bo', team: 'The Zen Owls', mates: ['Al'] };
  const pad = Math.max(RT.teamLinkBytes(link), RT.teamLinkBytes(small));
  const a = RT.encodeTeamLink(link, pad);
  const b = RT.encodeTeamLink(small, pad);
  assert.equal(a.length, b.length);
  assert.match(a, /^t\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(RT.decodeTeamLink(a), link);
  assert.deepEqual(RT.decodeTeamLink('#' + b), small);
  assert.notEqual(RT.encodeTeamLink(link, pad), a);
  for (let p = 0; p < 200; p++) assert.deepEqual(RT.decodeTeamLink(RT.encodeTeamLink(link, p)), link);
});

test('team link: frozen links keep decoding', () => {
  // Generated once and frozen: if this test fails, team links already handed out would stop working.
  assert.deepEqual(RT.decodeTeamLink('t.h7eCQNhqsuxS7iE17myFpo5Geih8bq9UnXcH0AYUYbdPTm5U-GBPCzxvM50Wvfuz23JUk6XaucKyjKLLCaxMQ-tKwxkZ9RfeNgrLgazE_C9pOVZRuXgA1fpsXCVlcR0'), link);
  assert.deepEqual(RT.decodeTeamLink('t.1zoptFvqWNhGlG_AXB5-mSUj4NWAXMz9Zl5OHSIUtKl2tA'),
    { recipient: 'Bob', team: 'The Cosmic Pandas', mates: ['Alice'] });
});

test('team link: not confused with pair links, invalid codes are rejected', () => {
  const code = RT.encodeTeamLink(link);
  assert.ok(RT.isTeamLink(code) && RT.isTeamLink('#' + code));
  for (let k = 0; k < 200; k++) assert.ok(!RT.isTeamLink(RT.encodeLink('Alice', 'Bob')));
  assert.throws(() => RT.decodeLink(code));
  for (const bad of ['', 't.', 't.A', 't.AAAA', 't.AAAAAAAAAA', 't.é', code.slice(2), code.slice(0, 40)]) {
    assert.throws(() => RT.decodeTeamLink(bad), undefined, bad);
  }
  // Past the nonce, a changed character is nearly always detected (1-byte check). Fixed code: no randomness.
  const fixed = 't.1zoptFvqWNhGlG_AXB5-mSUj4NWAXMz9Zl5OHSIUtKl2tA';
  let missed = 0;
  for (let i = 8; i < fixed.length - 1; i++) {
    const bad = fixed.slice(0, i) + (fixed[i] === 'A' ? 'B' : 'A') + fixed.slice(i + 1);
    try { RT.decodeTeamLink(bad); missed++; } catch { /* expected */ }
  }
  assert.ok(missed <= 1, 'missed ' + missed);
  assert.throws(() => RT.encodeTeamLink({ recipient: 'A', team: 'B', mates: [''] }));
  assert.throws(() => RT.encodeTeamLink({ recipient: 'A', team: 'B', mates: ['x'.repeat(43)] }));
});
