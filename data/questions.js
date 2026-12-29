// 問題データ。1つの問題は { id, set, step, key, answer, prompt, word, emoji, audio }
//   key    … 1回の出題で重ねないための見出し
//   answer … 紙に書く答え(「よむ」では、これを見せる)
//   prompt … 「かく」で見せる文字。ひらがなは、答えの字が □ になったことば
//   audio  … audio/ の中のファイル名(.mp3 をのぞいたもの)
//   kind   … けいさんだけ。"add"(足し算)か "sub"(引き算)。1回の出題に両方を混ぜるために使う
//   terms  … けいさんだけ。式の2つの数
// 一度公開した id は変えない、使いまわさない(復習の記録に使うため)

// 1字ずつの表。[ひらがな, id用のローマ字, 出題するローマ字(出さない字は ""), ことば, 絵]
const SEION = [
  ["あ", "a", "a", "あり", "🐜"], ["い", "i", "i", "いちご", "🍓"], ["う", "u", "u", "うさぎ", "🐰"], ["え", "e", "e", "えき", "🚉"], ["お", "o", "o", "おにぎり", "🍙"],
  ["か", "ka", "ka", "かさ", "🌂"], ["き", "ki", "ki", "きつね", "🦊"], ["く", "ku", "ku", "くるま", "🚗"], ["け", "ke", "ke", "けむし", "🐛"], ["こ", "ko", "ko", "ことり", "🐦"],
  ["さ", "sa", "sa", "さかな", "🐟"], ["し", "si", "shi", "しか", "🦌"], ["す", "su", "su", "すいか", "🍉"], ["せ", "se", "se", "せんべい", "🍘"], ["そ", "so", "so", "そり", "🛷"],
  ["た", "ta", "ta", "たこ", "🐙"], ["ち", "ti", "chi", "ちず", "🗺️"], ["つ", "tu", "tsu", "つき", "🌕"], ["て", "te", "te", "てぶくろ", "🧤"], ["と", "to", "to", "とけい", "⏰"],
  ["な", "na", "na", "なす", "🍆"], ["に", "ni", "ni", "にわとり", "🐔"], ["ぬ", "nu", "nu", "いぬ", "🐶"], ["ね", "ne", "ne", "ねこ", "🐱"], ["の", "no", "no", "きのこ", "🍄"],
  ["は", "ha", "ha", "はな", "🌸"], ["ひ", "hi", "hi", "ひこうき", "✈️"], ["ふ", "hu", "fu", "ふね", "🚢"], ["へ", "he", "he", "へび", "🐍"], ["ほ", "ho", "ho", "ほし", "⭐"],
  ["ま", "ma", "ma", "まる", "⭕"], ["み", "mi", "mi", "みかん", "🍊"], ["む", "mu", "mu", "むし", "🐞"], ["め", "me", "me", "めがね", "👓"], ["も", "mo", "mo", "くも", "☁️"],
  ["や", "ya", "ya", "やま", "🗻"], ["ゆ", "yu", "yu", "ゆきだるま", "⛄"], ["よ", "yo", "yo", "よる", "🌃"],
  ["ら", "ra", "ra", "らくだ", "🐫"], ["り", "ri", "ri", "りんご", "🍎"], ["る", "ru", "ru", "さる", "🐵"], ["れ", "re", "re", "はれ", "☀️"], ["ろ", "ro", "ro", "ろうそく", "🕯️"],
  ["わ", "wa", "wa", "わに", "🐊"], ["を", "wo", "", "ほん を よむ", "📖"], ["ん", "nn", "n", "きりん", "🦒"],
];
const DAKUON = [
  ["が", "ga", "ga", "てがみ", "✉️"], ["ぎ", "gi", "gi", "かぎ", "🔑"], ["ぐ", "gu", "gu", "ぬいぐるみ", "🧸"], ["げ", "ge", "ge", "ひげ", "🧔"], ["ご", "go", "go", "ごはん", "🍚"],
  ["ざ", "za", "za", "ざりがに", "🦞"], ["じ", "zi", "ji", "にじ", "🌈"], ["ず", "zu", "zu", "みず", "💧"], ["ぜ", "ze", "ze", "かぜ", "🍃"], ["ぞ", "zo", "zo", "ぞう", "🐘"],
  ["だ", "da", "da", "だんご", "🍡"], ["ぢ", "di", "", "はなぢ", "👃"], ["づ", "du", "", "みかづき", "🌙"], ["で", "de", "de", "でんわ", "☎️"], ["ど", "do", "do", "ぶどう", "🍇"],
  ["ば", "ba", "ba", "ばら", "🌹"], ["び", "bi", "bi", "えび", "🦐"], ["ぶ", "bu", "bu", "ぶた", "🐷"], ["べ", "be", "be", "べんとう", "🍱"], ["ぼ", "bo", "bo", "ぼうし", "👒"],
  ["ぱ", "pa", "pa", "かんぱい", "🥂"], ["ぴ", "pi", "pi", "えんぴつ", "✏️"], ["ぷ", "pu", "pu", "てんぷら", "🍤"], ["ぺ", "pe", "pe", "ぺろり", "👅"], ["ぽ", "po", "po", "さんぽ", "🚶"],
];

// 小さい字の入ったことば。[ことば, id用のローマ字, 絵]
const HIRAGANA_WORDS = [
  ["しゃしん", "syasin", "📷"], ["おちゃ", "otya", "🍵"], ["でんしゃ", "densya", "🚃"], ["じてんしゃ", "zitensya", "🚲"], ["しょうぼうしゃ", "syoubousya", "🚒"],
  ["きゅうきゅうしゃ", "kyuukyuusya", "🚑"], ["きんぎょ", "kingyo", "🐠"], ["ぎゅうにゅう", "gyuunyuu", "🥛"], ["ちきゅう", "tikyuu", "🌏"], ["きゅうり", "kyuuri", "🥒"],
  ["きょうりゅう", "kyouryuu", "🦖"], ["りゅう", "ryuu", "🐉"], ["ひょう", "hyou", "🐆"], ["かぼちゃ", "kabotya", "🎃"], ["びょういん", "byouin", "🏥"],
  ["りょうり", "ryouri", "🍳"], ["ちょうちょ", "tyoutyo", "🦋"], ["あくしゅ", "akusyu", "🤝"], ["じゃんけん", "zyanken", "✌️"], ["ひゃく", "hyaku", "💯"],
  ["やきゅう", "yakyuu", "⚾"], ["じゅうどう", "zyuudou", "🥋"], ["ぎょうざ", "gyouza", "🥟"], ["がっこう", "gakkou", "🏫"], ["らっぱ", "rappa", "🎺"],
  ["はっぱ", "happa", "🍁"], ["せっけん", "sekken", "🧼"], ["たっきゅう", "takkyuu", "🏓"], ["にっこり", "nikkori", "😊"],
];
const KATAKANA_WORDS = [
  ["ケーキ", "keeki", "🍰"], ["コーヒー", "koohii", "☕"], ["カレー", "karee", "🍛"], ["チーズ", "tiizu", "🧀"], ["ボール", "booru", "🏀"],
  ["サッカー", "sakkaa", "⚽"], ["ロケット", "roketto", "🚀"], ["キャベツ", "kyabetu", "🥬"], ["チョコレート", "tyokoreeto", "🍫"], ["クッキー", "kukkii", "🍪"],
  ["ヨット", "yotto", "⛵"], ["トラック", "torakku", "🚚"], ["シャツ", "syatu", "👕"], ["タクシー", "takusii", "🚕"], ["ジュース", "zyuusu", "🥤"],
  ["スプーン", "supuun", "🥄"], ["フォーク", "fooku", "🍴"], ["ギター", "gitaa", "🎸"], ["ラーメン", "raamen", "🍜"], ["ハンバーガー", "hanbaagaa", "🍔"],
  ["アイスクリーム", "aisukuriimu", "🍦"], ["ドーナツ", "doonatu", "🍩"], ["ベッド", "beddo", "🛏️"], ["ニュース", "nyuusu", "📰"], ["シャワー", "syawaa", "🚿"],
  ["ノート", "nooto", "📓"], ["ロボット", "robotto", "🤖"], ["チューリップ", "tyuurippu", "🌷"], ["リュック", "ryukku", "🎒"], ["カンガルー", "kangaruu", "🦘"],
  ["キャンプ", "kyanpu", "⛺"], ["スキー", "sukii", "⛷️"],
];
const ABC = ["えー", "びー", "しー", "でぃー", "いー", "えふ", "じー", "えいち", "あい", "じぇー", "けー", "える", "えむ",
  "えぬ", "おー", "ぴー", "きゅー", "あーる", "えす", "てぃー", "ゆー", "ぶい", "だぶりゅー", "えっくす", "わい", "ぜっと"];

// 足し算と、その逆の引き算を組にして作る。0 の出てくる式は出さない。
// 記号は全角。半角の「-」は、このフォントでは短くて見づらい
// 1: 答えや引かれる数が5まで  2: 10まで  3: くり上がり・くり下がり(1けたどうしの足し算と、その逆)
const SUMS = [];
for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) SUMS.push([a + b <= 5 ? 1 : a + b <= 10 ? 2 : 3, a, b]);
const calc = (kind, step, x, y) => {
  const add = kind === "add";
  const id = `ke-${x}${add ? "p" : "m"}${y}`;
  return { id, set: "keisan", step, key: id, kind, terms: [x, y], answer: String(add ? x + y : x - y), prompt: `${x}${add ? "＋" : "－"}${y}＝□`, audio: id };
};

export const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
export const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));

const letters = [...SEION.map((x) => [1, ...x]), ...DAKUON.map((x) => [2, ...x])];

export const QUESTIONS = [
  ...letters.map(([step, kana, id, , word, emoji]) => (
    { id: `hi-${id}`, set: "hiragana", step, key: kana, answer: kana, prompt: word.replace(kana, "□"), word, emoji, audio: `hi-${id}` })),
  ...HIRAGANA_WORDS.map(([word, id, emoji]) => (
    { id: `hw-${id}`, set: "hiragana", step: 3, key: word, answer: word, prompt: "", word, emoji, audio: `hw-${id}` })),
  ...letters.map(([step, kana, id]) => (
    { id: `ka-${id}`, set: "katakana", step, key: kana, answer: toKata(kana), prompt: kana, audio: `s-${id}` })),
  ...KATAKANA_WORDS.map(([word, id, emoji]) => (
    { id: `kw-${id}`, set: "katakana", step: 3, key: word, answer: word, prompt: toHira(word), word, emoji, audio: `kw-${id}` })),
  ...ABC.map((name, i) => {
    const c = String.fromCharCode(97 + i);
    return { id: `abc-${c}`, set: "abc", step: 1, key: c, answer: `${c.toUpperCase()} ${c}`, prompt: name, audio: `abc-${c}` };
  }),
  // 「を」「ぢ」「づ」は「お」「じ」「ず」と同じつづりになり、読みの答えが1つに決まらないので出さない
  ...letters.filter(([, , , romaji]) => romaji).map(([step, kana, id, romaji]) => (
    { id: `ro-${id}`, set: "romaji", step: step === 2 ? 3 : "あいうえお".includes(kana) ? 1 : 2, key: kana, answer: romaji, prompt: kana, audio: `s-${id}` })),
  ...SUMS.map(([step, a, b]) => calc("add", step, a, b)),
  ...SUMS.map(([step, a, b]) => calc("sub", step, a + b, b)),
];

// 範囲の名前と、しぼりこみ
export const SETS = {
  hiragana: { name: "ひらがな", steps: ["あ〜ん", "が・ぱ など", "ちいさい じ"] },
  katakana: { name: "カタカナ", steps: ["ア〜ン", "ガ・パ など", "ちいさい じ・ー"] },
  abc: { name: "ABC", steps: [] },
  romaji: { name: "ローマじ", steps: ["a i u e o", "ka〜n", "ga・pa など"] },
  keisan: { name: "たしざん・ひきざん", steps: ["5まで", "10まで", "10より おおきい"], writeOnly: true },
};
