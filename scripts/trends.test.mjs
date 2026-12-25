import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePeriod, rankTrends } from '../src/lib/trends.js';
import { validateRankings } from './lib/validate-rankings.mjs';

const now = new Date('2026-12-24T00:00Z');
const sources = { a: { url: 'https://example.org', published: '2026-12-01' } };
const wave = (slug, period, revival = false) => ({ slug, period, revival, basis: 'test', sources: ['a'] });
const words = new Map([...('abcdefg')].map(slug => [slug, { slug, first_seen: '1985' }]));
const rank = waves => rankTrends({ waves, sources }, words, 20, now);
const order = rows => rows.map(row => row.slug).join('');

test('newest wave overrides debut, without modifying shared popular entries', () => {
  const rows = rank([wave('a', '1999'), wave('b', '2025-12'), wave('a', '2026', true)]);
  assert.equal(order(rows), 'ab');
  assert.equal(rows[0].revival, true);
  assert.equal(words.get('a').revival, undefined);
});

test('overlap by start then precision, ties by slug even when reversed', () => {
  const waves = ['2026', '2026-H2', '2026-Q3', '2026-07', '2026-08', '2026-07', '2025-12']
    .map((period, i) => wave('abcdefg'[i], period));
  assert.equal(order(rank(waves)), 'edfcbag');
  assert.equal(order(rank(waves.reverse())), 'edfcbag');
  assert.deepEqual(parsePeriod('2026-Q3'), { year: '2026', start: 7, span: 3 });
});

test('unknown, invalid, future, missing source and missing word do not rank', () => {
  const bad = [null, undefined, 2025, '', '2026-00', '2026-13', '2026-1', '2026-H3',
    '2026-Q0', '2026-Q5', '2026-02-29', '2026年頃', '2027'];
  assert.deepEqual(rank([...bad.map(value => wave('a', value)), wave('z', '2025'),
    { ...wave('b', '2026'), sources: ['unknown'] }, { ...wave('c', '2026'), basis: '' }]), []);
});

test('all curated waves resolve to a word and dated source', () => {
  const load = name => JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url)));
  const trends = load('trends');
  const index = new Map(load('words').map(word => [word.slug, word]));
  for (const entry of trends.waves) {
    assert.equal(rankTrends({ ...trends, waves: [entry] }, index, 1).length, 1, entry.slug);
  }
  for (const source of Object.values(trends.sources)) {
    assert.equal(new URL(source.url).protocol, 'https:');
    const date = source.published ?? source.updated;
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
  }
});

test('deduplicate before limiting, skip future months, preserve revival on a tied period', () => {
  const waves = [
    wave('a', '2026-11'), wave('a', '2026-11', true), wave('b', '2026-10'),
    wave('c', '2026-12'), wave('d', '2026-Q3')
  ];
  const rows = rankTrends({ waves, sources }, words, 2, new Date('2026-11-30T23:59:59Z'));
  assert.equal(order(rows), 'ab');
  assert.equal(rows[0].revival, true);
  assert.equal(order(rank(waves)), 'cabd');
});

test('natural seasons compare by start across calendar years', () => {
  const periods = ['2026-summer', '2026-06', '2026-Q3', '2025-winter', '2026-01', '2026-spring'];
  const rows = rank(periods.map((period, i) => wave('abcdef'[i], period)));
  assert.equal(order(rows), 'cbafed');
  assert.deepEqual(rows[2], { ...words.get('a'), revival: false });
  assert.equal(parsePeriod('2026-fall'), null);
});

function fixture() {
  return {
    heat: { popular: ['b', 'a'], updated: '2026-11-01' },
    trends: { sources: { a: { ...sources.a, title: 'Survey' } }, waves: [wave('a', '2026-10')] },
  };
}

test('legacy latest is rejected even when the slugs are valid', () => {
  const { heat, trends } = fixture();
  heat.latest = ['b', 'a'];
  assert.throws(() => validateRankings(heat, trends, words, now), /heat.json.latest/);
});

test('reject malformed or untraceable evidence before filtering or truncating', () => {
  for (const change of [
    t => { t.waves = []; },
    t => { t.sources.a.title = ' '; },
    t => { t.sources.a.url = 'javascript:alert(1)'; },
    t => { t.sources.a.published = '2026-02-30'; },
    t => { t.sources.a.published = '2026-12-25'; },
    t => { t.sources.a.published = '2025-12-01'; },
    t => { t.waves[0].period = '2026-13'; },
    t => { t.waves[0].period = '2027'; },
    t => { t.waves[0].slug = 'unknown'; },
    t => { t.waves[0].basis = ' '; },
    t => { t.waves[0].revival = 'false'; },
    t => { t.waves[0].sources = ['missing']; },
    t => { t.waves[0].sources = []; },
    t => { t.waves.push({ ...t.waves[0] }); },
  ]) {
    const { heat, trends } = fixture();
    change(trends);
    assert.throws(() => validateRankings(heat, trends, words, now), /trends.json/, String(change));
  }
});

test('adding a documented wave reorders latest only, dedupes before the cap', () => {
  const { heat, trends } = fixture();
  const check = () => validateRankings(heat, trends, words, now);
  const before = check();
  trends.waves.push(wave('b', '2026-11'), wave('b', '2026-12', true));
  assert.deepEqual(before.latest.map(w => w.slug), ['a']);
  assert.equal(order(check().latest), 'ba');
  assert.deepEqual(check().popular, before.popular);
  const many = new Map(words);
  for (let i = 0; i < 25; i++) {
    const slug = 'entry-' + i;
    many.set(slug, { slug });
    trends.waves.push(wave(slug, '2026-01'));
  }
  assert.equal(validateRankings(heat, trends, many, now).latest.length, 20);
  trends.waves.at(-1).basis = '';
  assert.throws(() => validateRankings(heat, trends, many, now), /basis/);
});
