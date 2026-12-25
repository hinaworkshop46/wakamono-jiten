import { HEAT_MAX, parsePeriod, rankTrends } from '../../src/lib/trends.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Validate the complete input, including older waves and items below the display limit.
export function validateRankings(heat, trends, words, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value <= today && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

  check(record(heat), 'heat.json 必须是对象');
  check(!Object.hasOwn(heat, 'latest'), 'heat.json.latest 已停用，请在 trends.json 维护最新热词');
  check(validDate(heat.updated), 'heat.json.updated 日期无效');
  check(Array.isArray(heat.popular) && heat.popular.length > 0 && heat.popular.length <= HEAT_MAX,
    `heat.json.popular 应有 1–${HEAT_MAX} 条`);
  const popular = heat.popular.map((slug, index) => {
    check(words.has(slug) && heat.popular.indexOf(slug) === index, `heat.json.popular[${index}] 未知或重复 slug ${slug}`);
    return words.get(slug);
  });

  check(record(trends) && record(trends.sources), 'trends.json.sources 必须是来源对象');
  const { sources, waves } = trends;
  for (const [id, source] of Object.entries(sources)) {
    const at = 'trends.json.sources.' + id;
    check(text(id) && id === id.trim() && record(source) && text(source.title), at + ' 需要来源键和 title');
    const url = source.url;
    check(text(url) && /^https:\/\/[^\s/]+/i.test(url) && !/\s/.test(url) && URL.canParse(url), at + ' 需要有效 HTTPS URL');
    check(source.published !== undefined || source.updated !== undefined, at + ' 缺少 published 或 updated');
    for (const key of ['published', 'updated']) {
      if (Object.hasOwn(source, key)) check(validDate(source[key]), at + '.' + key + ' 日期无效或尚未到来');
    }
    if (source.published && source.updated) check(source.updated >= source.published, at + ' 更新日早于发表日');
  }

  check(Array.isArray(waves) && waves.length > 0, 'trends.json.waves 需要非空数组');
  const seen = new Set();
  for (const [index, wave] of waves.entries()) {
    const at = `trends.json.waves[${index}] ${wave?.slug ?? ''}`;
    check(record(wave) && words.has(wave.slug), at + ' 未知 slug');
    const period = parsePeriod(wave.period);
    check(period, at + ' period 格式无效');
    const start = period.year + '-' + String(period.start).padStart(2, '0');
    check(start <= today.slice(0, 7), at + ' period 尚未开始');
    const key = wave.slug + '/' + wave.period;
    check(!seen.has(key), at + ' 重复波次 ' + key);
    seen.add(key);
    check(text(wave.basis), at + ' 缺少 basis');
    check(wave.revival === undefined || typeof wave.revival === 'boolean', at + ' revival 应为布尔值');
    const refs = wave.sources;
    check(Array.isArray(refs) && refs.length > 0 && new Set(refs).size === refs.length &&
      refs.every(id => text(id) && Object.hasOwn(sources, id)), at + ' 来源为空、重复或未登记');
    // Earlier sources can support context, but cannot alone document a later wave.
    check(refs.some(id => (sources[id].updated ?? sources[id].published) >= start), at + ' 全部来源早于传播时段');
  }
  const latest = rankTrends(trends, words, HEAT_MAX, now);
  check(latest.length > 0, 'trends.json 无可展示词条');
  return { latest, popular };
}
