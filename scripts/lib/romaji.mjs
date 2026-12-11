/**
 * かな → ローマ字（ヘボン式ベース、長音記号なし）。
 * 表示用の romaji と slug 生成に使う。外来語の正確な原綴りではなく、
 * 日本語話者にとって読みやすい転写を優先する。
 */

const TWO_CHAR = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  てぃ: 'ti', でぃ: 'di', ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
  しぇ: 'she', ちぇ: 'che', じぇ: 'je',
};

const ONE_CHAR = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa', ゔ: 'vu',
  ゐ: 'i', ゑ: 'e',
};

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);

/** カタカナ → ひらがな。 */
export function katakanaToHiragana(value) {
  return String(value ?? '').replace(/[\u30a1-\u30f6]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );
}

/**
 * かな文字列をローマ字にする。
 * - 「っ」は次の子音を重ねる
 * - 「ー」は直前の母音を繰り返す
 * - 漢字・記号は無視
 */
export function kanaToRomaji(value) {
  const text = katakanaToHiragana(String(value ?? ''))
    .replace(/[\s\u3000・･·:：;；,，.。!！?？'"“”‘’「」『』（）()\[\]【】<>＜＞~〜～\-—–_/\\|｜+＋=＝*＊#＃@＠&＆%％]/g, '');
  const chars = Array.from(text);
  let result = '';
  let previousVowel = '';
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    if (char === 'っ') {
      const next = chars[i + 1];
      const nextPair = next ? chars.slice(i + 1, i + 3).join('') : '';
      const romaji = TWO_CHAR[nextPair] ?? ONE_CHAR[next] ?? '';
      if (romaji) result += romaji[0];
      continue;
    }
    if (char === 'ー' || char === 'ｰ') {
      if (previousVowel) result += previousVowel;
      continue;
    }
    const pair = chars.slice(i, i + 2).join('');
    if (TWO_CHAR[pair]) {
      result += TWO_CHAR[pair];
      previousVowel = [...TWO_CHAR[pair]].reverse().find((c) => VOWELS.has(c)) ?? '';
      i += 1;
      continue;
    }
    const romaji = ONE_CHAR[char];
    if (romaji) {
      result += romaji;
      previousVowel = [...romaji].reverse().find((c) => VOWELS.has(c)) ?? '';
    }
  }
  return result.toLowerCase();
}

/** slug 用。英数字とハイフンだけにし、連続ハイフンを畳む。 */
export function toSlug(value) {
  const romaji = kanaToRomaji(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return romaji || 'word';
}
