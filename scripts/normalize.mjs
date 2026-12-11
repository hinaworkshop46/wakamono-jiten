#!/usr/bin/env node
/**
 * 去重キーの正規化。
 *
 * 同一語が「表記ゆれ」（全角/半角・カタカナ/ひらがな・長音・中黒・空白・
 * 記号・強調の繰り返し）で別エントリにならないよう、比較用の canonical key
 * を作る。表示用の語形は変えない。
 *
 * 使い方:
 *   node scripts/normalize.mjs "モナー"
 *   node scripts/normalize.mjs --file candidates.txt
 *   node scripts/normalize.mjs --json "ギャル語"
 */
import { readFileSync } from 'node:fs';

const KATAKANA_RE = /[\u30a1-\u30f6]/g;
const HIRAGANA_RE = /[\u3041-\u3096]/g;

/** カタカナ → ひらがな。 */
export function toHiragana(value) {
  return String(value ?? '').replace(KATAKANA_RE, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );
}

/** ひらがな → カタカナ。 */
export function toKatakana(value) {
  return String(value ?? '').replace(HIRAGANA_RE, (char) =>
    String.fromCharCode(char.charCodeAt(0) + 0x60)
  );
}

/**
 * 比較時に落とす記号。空白・中黒・引用符・括弧・句読点・矢印・スラッシュなど。
 * 数字と英字は残す（「B級」「9」などが語形の一部になるため）。
 */
const DROP_CHARS_RE =
  /[\s\u3000\u00a0・･·•∙:：;；,，.。!！?？'"“”‘’「」『』（）()\[\]【】<>＜＞~〜～\-—–―_＿/／\\|｜+＋=＝*＊#＃@＠&＆%％^＾`｀]/g;

/** 矢印より前を headword とみなす（「うざ ⇒ うざい」→「うざ」）。 */
const ARROW_RE = /[⇒→]|=>|->/;

/**
 * canonical key:
 *  1. NFKC（全角英数→半角、半角カナ→全角）
 *  2. 小文字化
 *  3. 矢印以降を捨てる
 *  4. 空白・中黒・括弧・句読点などの記号を除去
 *  5. カタカナ → ひらがな（ひらがな/カタカナ表記を同一視）
 *  6. 長音「ー」を除去
 *  7. 同じ文字の 3 連以上を 1 文字に畳む（「すごーーい」等の強調）
 *
 * 末尾の「っ」は落とさない。「こわ」と「こわっ」、「やば」と「やばっ」のように
 * 別エントリとして立てる語があり、落とすと誤って重複扱いになるため。
 */
export function canonicalKey(value) {
  let text = String(value ?? '').normalize('NFKC').toLowerCase();
  text = text.split(ARROW_RE)[0];
  text = text.replace(DROP_CHARS_RE, '');
  text = toHiragana(text);
  text = text.replace(/[ーｰ]/g, '');
  text = text.replace(/(.)\1{2,}/gu, '$1');
  return text.trim();
}

/**
 * 去重候補キー。canonicalKey に加え、末尾の「ー」「ん」「ぁぃぅぇぉ」を落とした
 * ゆるい形も返す。merge はこの集合の交差で重複判定する。
 */
export function variantKeys(value) {
  const base = canonicalKey(value);
  if (!base) return new Set();
  const keys = new Set([base]);
  const loose = base.replace(/[んぁぃぅぇぉゎ]/gu, '');
  if (loose) keys.add(loose);
  return keys;
}

/** 2 つの語形が同一語とみなせるか。 */
export function isSameWord(a, b) {
  const left = variantKeys(a);
  for (const key of variantKeys(b)) {
    if (left.has(key)) return true;
  }
  return false;
}

function main(argv) {
  const args = argv.slice(2);
  const json = args.includes('--json');
  const fileIndex = args.indexOf('--file');
  let values;

  if (fileIndex !== -1) {
    const path = args[fileIndex + 1];
    if (!path) {
      console.error('--file にファイルパスが必要です');
      process.exit(1);
    }
    values = readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } else {
    values = args.filter((arg) => arg !== '--json');
  }

  if (values.length === 0) {
    console.error('使い方: node scripts/normalize.mjs [--json] "<語>" | --file <path>');
    process.exit(1);
  }

  if (json) {
    console.log(
      JSON.stringify(
        values.map((value) => ({
          input: value,
          key: canonicalKey(value),
          variants: [...variantKeys(value)],
        })),
        null,
        2
      )
    );
    return;
  }

  for (const value of values) {
    console.log(`${canonicalKey(value)}\t${value}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv);
}
