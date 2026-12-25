import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'parse5';
import { absoluteUrl, withBase } from '../src/lib/site.js';
import { validateRankings } from './lib/validate-rankings.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const data = name => JSON.parse(read('src/data/' + name + '.json'));
const words = new Map(data('words').map(word => [word.slug, word]));
const { latest, popular } = validateRankings(data('heat'), data('trends'), words);
const home = parse(read('dist/index.html'));
const hot = parse(read('dist/hot/index.html'));
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
const text = node => node.value ?? node.childNodes.map(text).join('');
const classes = name => node => attr(node, 'class')?.split(/\s+/).includes(name);
const path = word => '/words/' + word.slug + '/';

function find(root, matches) {
  const results = [];
  function visit(node) {
    if (matches(node)) results.push(node);
    node.childNodes?.forEach(visit);
  }
  visit(root);
  return results;
}

function one(root, matches, label) {
  const nodes = find(root, matches);
  assert.equal(nodes.length, 1, label);
  return nodes[0];
}

function checkLinks(root, selector, name, expected) {
  const links = find(root, classes(selector));
  assert.deepEqual(links.map(a => attr(a, 'href')), expected.map(w => withBase(path(w))), selector);
  assert.deepEqual(links.map(a => text(one(a, classes(name), name)).trim()), expected.map(w => w.word), name);
}

checkLinks(home, 'today-card', 'today-word', latest.slice(0, 1));
const lists = find(hot, node => attr(node, 'type') === 'application/ld+json')
  .flatMap(node => JSON.parse(text(node))).filter(item => item['@type'] === 'ItemList');
assert.equal(lists.length, 2);
const count = one(hot, classes('page-count'), '榜单计数');
assert.equal(text(count).trim().replace(/\s+/g, ' '), `最新热词 ${latest.length} 个 · 常用热词 ${popular.length} 个`);

for (const [id, title, entries] of [['latest', '最新热词榜', latest], ['popular', '常用热词榜', popular]]) {
  const section = one(home, node => attr(node, 'aria-labelledby') === 'home-hot-' + id, id);
  const panel = one(hot, node => attr(node, 'id') === id, id);
  checkLinks(section, 'home-hot-link', 'home-hot-word', entries.slice(0, 5));
  checkLinks(panel, 'hot-link', 'hot-word', entries);
  for (const [root, rank, rows] of [[section, 'home-hot-rank', entries.slice(0, 5)], [panel, 'hot-rank', entries]]) {
    assert.deepEqual(find(root, classes(rank)).map(node => text(node).trim()), rows.map((_, i) => String(i + 1)), rank);
  }
  const list = lists.find(item => item.name === title);
  assert.equal(list?.numberOfItems, entries.length, title);
  assert.deepEqual(list.itemListElement.map(({ position, name, url }) => [position, name, url]),
    entries.map((word, i) => [i + 1, word.word, absoluteUrl(path(word))]), title);
  console.log(`✓ ${title} 首页、完整榜、JSON-LD 一致，实际展示 ${entries.length} 条：${entries.map(w => w.slug).join(', ')}`);
}
