import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const words = JSON.parse(fs.readFileSync(path.join(root, 'src/data/words.json'), 'utf8'));
const audit = JSON.parse(fs.readFileSync(path.join(root, 'scripts/template-audit.json'), 'utf8'));

function normalize(text, word) {
  let value = String(text ?? '');
  const targets = [word.word, word.kana, word.romaji].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const target of targets) value = value.split(target).join('X');
  return value.trim();
}

const errors = [];
let fragmentCount = 0;
const exampleOwners = new Map();
const legacyDialogue = new Map();
const batchDialogue = new Map();
const nuanceOwners = new Map();

for (const word of words) {
  const flags = audit.bySlug?.[word.slug] ?? {};
  const hasDialogue = Array.isArray(word.dialogue) && word.dialogue.length > 0;

  if (!hasDialogue && !flags.hiddenExamples) {
    for (const [index, example] of (word.examples ?? []).entries()) {
      const key = normalize(example.ja, word);
      if (!key) continue;
      if (exampleOwners.has(key)) errors.push(`example duplicate: ${word.slug} examples.${index} == ${exampleOwners.get(key)} :: ${key}`);
      else exampleOwners.set(key, `${word.slug} examples.${index}`);
    }
  }

  for (const [index, turn] of (word.dialogue ?? []).entries()) {
    if (String(turn.ja ?? '').includes('、、')) errors.push(`double comma: ${word.slug} dialogue.${index} :: ${turn.ja}`);
    const key = normalize(turn.ja, word);
    if (!key) continue;
    const owner = `${word.slug} dialogue.${index}`;
    if (word.rewrite_batch) {
      if (legacyDialogue.has(key)) errors.push(`new dialogue collides with legacy: ${owner} == ${legacyDialogue.get(key)} :: ${key}`);
      if (exampleOwners.has(key)) errors.push(`new dialogue collides with visible example: ${owner} == ${exampleOwners.get(key)} :: ${key}`);
      if (batchDialogue.has(key)) errors.push(`batch dialogue duplicate: ${owner} == ${batchDialogue.get(key)} :: ${key}`);
      batchDialogue.set(key, owner);
    } else {
      if (!legacyDialogue.has(key)) legacyDialogue.set(key, owner);
    }
  }

  if (!flags.hiddenNuance) {
    if (/^在.{1,12}里用|对正在|对[^。]{0,20}的人说|里用，对/.test(String(word.nuance ?? ''))) errors.push(`nuance template: ${word.slug} :: ${word.nuance}`);
    const key = String(word.nuance ?? '').trim();
    if (key) {
      const owners = nuanceOwners.get(key) ?? [];
      owners.push(word.slug);
      nuanceOwners.set(key, owners);
    }
  }
}

for (const [key, owners] of nuanceOwners) {
  if (owners.length > 2) errors.push(`nuance repeated ${owners.length}x: ${owners.slice(0, 5).join(', ')} :: ${key}`);
}

if (errors.length > 0) {
  console.error(`template validation failed: ${errors.length} issue(s)`);
  for (const error of errors.slice(0, 50)) console.error(`- ${error}`);
  process.exit(1);
}


for (const batchField of ['nuance_batch_6', 'nuance_batch_7', 'nuance_batch_8', 'nuance_batch_9', 'nuance_batch_10', 'nuance_batch_11', 'nuance_batch_12', 'nuance_batch_13', 'nuance_batch_14', 'nuance_batch_15', 'nuance_batch_16', 'nuance_batch_17', 'nuance_batch_18', 'nuance_batch_19', 'nuance_batch_20', 'nuance_batch_21', 'nuance_batch_22', 'nuance_batch_23', 'nuance_batch_24', 'nuance_batch_25', 'nuance_batch_26', 'nuance_batch_27', 'nuance_batch_28', 'nuance_batch_29', 'nuance_batch_30', 'nuance_batch_31', 'nuance_batch_32']) {
  const nuanceBatch = words.filter((word) => word[batchField]);
  const formulaCount = nuanceBatch.filter((word) => /很.{0,10}，(对|跟).{0,12}会/.test(String(word.nuance ?? ''))).length;
  if (formulaCount > 15) errors.push(`${batchField} formula pattern: ${formulaCount} > 15`);
  const formCounts = {};
  for (const word of nuanceBatch) {
    // 老词批用短句形态，不参与八形态计数，只查 15-120 字长度。
    if (!word.nuance_form) {
      const length = String(word.nuance ?? '').length;
      if (length < 15 || length > 120) errors.push(`${batchField} nuance length ${length}: ${word.slug}`);
      continue;
    }
    formCounts[word.nuance_form] = (formCounts[word.nuance_form] ?? 0) + 1;
  }
  for (const [form, count] of Object.entries(formCounts)) if (count > 10) errors.push(`${batchField} form ${form}: ${count} > 10`);
}
console.log(`template validation passed: ${exampleOwners.size} visible examples, ${legacyDialogue.size} legacy dialogue lines, ${batchDialogue.size} new batch lines, ${nuanceOwners.size} visible nuances`);
