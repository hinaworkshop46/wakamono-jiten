import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wordsPath = path.join(root, 'src/data/words.json');
const outPath = path.join(root, 'scripts/template-audit.json');
const relevancePath = path.join(root, 'scripts/dialogue-relevance.json');
const relevance = fs.existsSync(relevancePath) ? JSON.parse(fs.readFileSync(relevancePath, 'utf8')) : [];
const words = JSON.parse(fs.readFileSync(wordsPath, 'utf8'));

const EXAMPLE_PATTERNS = [
  { id: 'example-now-still-used', re: /^「?X」?って、今でも使う言葉なの？$/ },
  { id: 'example-sns-seen', re: /^SNSで「?X」?って見かけたけど、何のこと？$/ },
  { id: 'example-now-mood', re: /^「?X」?って、まさに今の気分だわ。$/ },
  { id: 'example-reply', re: /^「?X」?って返せばいい？$/ },
  { id: 'example-call-resistance', re: /^彼のこと「?X」?って呼ぶの、ちょっと抵抗あるな。$/ },
  { id: 'example-timeline', re: /^「?X」?、最近タイムラインでよく流れてくる。$/ },
  { id: 'example-say-becomes', re: /^そんなこと言われたら「?X」?ってなるよ。$/ },
  { id: 'example-conversation-meaning', re: /^会話で「?X」?が出てきたけど、どういう意味？$/ },
  { id: 'example-english', re: /^「?X」?を英語で言うと$/ },
  { id: 'example-call-resistance-short', re: /^「?X」?って呼ぶの、抵抗ある$/ },
];

const NUANCE_PATTERNS = [
  { id: 'nuance-anyone-light', text: '谁都能用，语感轻松。' },
  { id: 'nuance-dead-generic', text: '已基本不用，属于死语，只在怀旧或解释旧词时出现。无明显冒犯性，按普通口语使用即可。' },
  { id: 'nuance-friends-avoid-formal', text: '朋友之间可用，对上级或正式场合避免。' },
];

// 口语省略在 LINE 里是真实感，不算碎片。以下收尾是自然省略：
// かも / そうで（元気そうで）/ んで・いで（关西方言句尾）/ のに（不满收尾）/ 子ども（名词自带も）。
const NATURAL_DIALOGUE_TAIL = /(かも|そうで|んで|いで|のに|子ども)$/;
// 明确语义完整、只是用了破折号或省略的说法，单列白名单。
const NATURAL_DIALOGUE_LINES = new Set(['他人の炎上、良かった-この距離で', '自分で']);

function isDialogueFragment(text) {
  const ja = String(text ?? '').trim();
  if (!ja || ja.length <= 6) return false;
  if (/[。？!！]$/.test(ja)) return false;
  if (/(よ|ね|だ|だよ|だな|か|の|わ|ぞ|ぜ|ろ|な|た|る|い|っ)$/.test(ja)) return false;
  if (NATURAL_DIALOGUE_TAIL.test(ja) || NATURAL_DIALOGUE_LINES.has(ja)) return false;
  // 句尾停在格助词 / て形 / 条件形：谓语被截断，读不出完整意思。
  return /(で|に|は|も|を|へ|や|の|まで|ば)$/.test(ja);
}

function normalize(text, word) {
  let value = String(text ?? '');
  const targets = [word.word, word.kana, word.romaji].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const target of targets) value = value.split(target).join('X');
  return value.trim();
}

const exampleCounts = new Map();
const nuanceCounts = new Map();
for (const word of words) {
  for (const example of word.examples ?? []) {
    const key = normalize(example.ja, word);
    if (!exampleCounts.has(key)) exampleCounts.set(key, []);
    exampleCounts.get(key).push(word.slug);
  }
  const nuance = String(word.nuance ?? '').trim();
  if (!nuanceCounts.has(nuance)) nuanceCounts.set(nuance, []);
  nuanceCounts.get(nuance).push(word.slug);
}

const entries = [];
const bySlug = {};
const dialogueIssues = [];
const dialogueFragments = [];
const summary = { examples: {}, nuances: {}, hiddenExamples: 0, hiddenNuance: 0, meaningDuplicates: 0 };
const hiddenExampleSlugs = new Set();
const hiddenNuanceSlugs = new Set();

for (const word of words) {
  const slug = word.slug;
  bySlug[slug] = { hiddenExamples: false, hiddenNuance: false };
  if (Array.isArray(word.dialogue) && word.dialogue.length > 0) {
    const targetCount = word.dialogue.reduce(
      (total, turn) => total + String(turn.ja ?? '').split(word.word).length - 1,
      0
    );
    const bothStart =
      word.dialogue.length >= 2 &&
      String(word.dialogue[0].ja ?? '').startsWith(word.word) &&
      String(word.dialogue[1].ja ?? '').startsWith(word.word);
    if (targetCount > 1 || bothStart) {
      dialogueIssues.push({ slug, word: word.word, targetCount, bothStart });
    }
    for (const [index, turn] of word.dialogue.entries()) {
      const ja = String(turn.ja ?? '');
      // 碎片 = 语义真断裂：句尾停在格助词/て形/条件形，谓语没说完。
      // 只缺句末标点不算（LINE 口语本来就不加「。」）。
      if (isDialogueFragment(ja)) {
        dialogueFragments.push({ slug, field: `dialogue.${index}`, ja });
      }
    }
  }
  const hasDialogue = Array.isArray(word.dialogue) && word.dialogue.length > 0;

  for (const [index, example] of (word.examples ?? []).entries()) {
    const normalized = normalize(example.ja, word);
    const known = EXAMPLE_PATTERNS.find((pattern) => pattern.re.test(normalized));
    const duplicates = exampleCounts.get(normalized) ?? [];
    const templateId = known?.id ?? (duplicates.length >= 2 ? `example-duplicate-${duplicates.length}` : null);
    if (!templateId) continue;
    summary.examples[templateId] = (summary.examples[templateId] ?? 0) + 1;
    const replaced = hasDialogue;
    entries.push({ slug, field: `examples.${index}`, template: templateId, replaced });
    if (!replaced) {
      bySlug[slug].hiddenExamples = true;
      hiddenExampleSlugs.add(slug);
    }
  }

  const nuance = String(word.nuance ?? '').trim();
  const knownNuance = NUANCE_PATTERNS.find((pattern) => pattern.text === nuance);
  const nuanceDuplicates = nuanceCounts.get(nuance) ?? [];
  const nuanceTemplate = knownNuance?.id ?? (nuanceDuplicates.length > 2 ? 'nuance-duplicate' : null);
  if (nuanceTemplate) {
    summary.nuances[nuanceTemplate] = (summary.nuances[nuanceTemplate] ?? 0) + 1;
    const replaced = false;
    entries.push({ slug, field: 'nuance', template: nuanceTemplate, replaced });
    bySlug[slug].hiddenNuance = true;
    hiddenNuanceSlugs.add(slug);
  }
}

for (const word of words) {
  const match = String(word.meaning_zh ?? '').match(/(（[^（）]{2,30}）)\1/);
  if (match) summary.meaningDuplicates += 1;
}

const result = {
  generatedFrom: 'src/data/words.json',
  summary: {
    ...summary,
    hiddenExamples: hiddenExampleSlugs.size,
    hiddenNuance: hiddenNuanceSlugs.size,
    entries: entries.length,
    dialogueIssues: dialogueIssues.length,
    dialogueFragments: dialogueFragments.length,
    dialogueRelevance: {
      total: Array.isArray(relevance) ? relevance.length : 0,
      fail: Array.isArray(relevance) ? relevance.filter((row) => row.verdict === 'fail').length : 0,
      byType: Array.isArray(relevance) ? relevance.filter((row) => row.verdict === 'fail').reduce((acc, row) => { acc[row.type ?? '其他'] = (acc[row.type ?? '其他'] ?? 0) + 1; return acc; }, {}) : {},
    },
  },
  bySlug,
  dialogueIssues,
  dialogueFragments,
  entries,
};
fs.writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result.summary, null, 2));
