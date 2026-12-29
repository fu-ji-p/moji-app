// 問題データと配布ファイルの検証。違反が1つでもあれば終了コード1で終わる。
//   npm run validate
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { QUESTIONS, SETS, toHira, toKata } from "../data/questions.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const errors = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);

const SEION = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん";
const DAKUON = "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ";
// 「ローマ字のつづり方」(令和7年 内閣告示第4号)の本表。お・じ・ずと同じつづりになる を・ぢ・づ はのぞく
const ROMAJI = Object.fromEntries(`
あ a い i う u え e お o か ka き ki く ku け ke こ ko さ sa し shi す su せ se そ so た ta ち chi つ tsu て te と to
な na に ni ぬ nu ね ne の no は ha ひ hi ふ fu へ he ほ ho ま ma み mi む mu め me も mo や ya ゆ yu よ yo
ら ra り ri る ru れ re ろ ro わ wa ん n が ga ぎ gi ぐ gu げ ge ご go ざ za じ ji ず zu ぜ ze ぞ zo
だ da で de ど do ば ba び bi ぶ bu べ be ぼ bo ぱ pa ぴ pi ぷ pu ぺ pe ぽ po`.trim().split(/\s+/).reduce((a, x, i, all) => (i % 2 ? a : [...a, [x, all[i + 1]]]), []));

// --- 問題データ ---
const ids = new Set();
for (const q of QUESTIONS) {
  if (ids.has(q.id)) err(q.id, "id が重複している");
  ids.add(q.id);
  if (!SETS[q.set]) err(q.id, `set が正しくない: ${q.set}`);
  if (!q.key || !q.answer || !q.audio) err(q.id, "key・answer・audio のどれかがない");
  if (q.set === "hiragana") {
    if (!q.word || !q.emoji) err(q.id, "ことばか絵がない");
    if (q.step < 3) {
      if (q.word.split(q.answer).length !== 2) err(q.id, `ことばの中に「${q.answer}」がちょうど1つではない: ${q.word}`);
      if (q.prompt.replace("□", q.answer) !== q.word) err(q.id, `□ の位置がおかしい: ${q.prompt}`);
      if (/[ゃゅょっー]/.test(q.word)) err(q.id, `まだ習わない小さい字がある: ${q.word}`);
    } else if (!/[ゃゅょっ]/.test(q.answer)) err(q.id, `小さい字がない: ${q.answer}`);
    if (!/^[ぁ-ん ]+$/.test(q.word)) err(q.id, `ひらがなではない: ${q.word}`);
  }
  if (q.set === "katakana") {
    if (!/^[ァ-ンー]+$/.test(q.answer)) err(q.id, `カタカナではない: ${q.answer}`);
    if (toHira(q.answer) !== q.prompt || toKata(q.prompt) !== q.answer) err(q.id, "ひらがなとカタカナが合わない");
    if (q.step === 3 && !/[ャュョッー]/.test(q.answer)) err(q.id, `小さい字も「ー」もない: ${q.answer}`);
  }
  if (q.set === "abc" && !/^([A-Z]) ([a-z])$/.test(q.answer)) err(q.id, `大文字と小文字の組ではない: ${q.answer}`);
  if (q.set === "romaji" && ROMAJI[q.key] !== q.answer) err(q.id, `つづりがちがう: ${q.key} → ${q.answer}`);
  if (q.set === "keisan") {
    const m = q.prompt.match(/^(\d+)([＋－])(\d+)＝□$/);
    const [x, y] = m ? [Number(m[1]), Number(m[3])] : [];
    const big = m && m[2] === "＋" ? x + y : x;
    if (!m || (m[2] === "＋") !== (q.kind === "add") || String(q.terms) !== `${x},${y}`) err(q.id, `式がおかしい: ${q.prompt}`);
    else {
      if (Number(q.answer) !== (m[2] === "＋" ? x + y : x - y) || Number(q.answer) < 1) err(q.id, `答えがちがう: ${q.prompt} ${q.answer}`);
      if (q.step !== (big <= 5 ? 1 : big <= 10 ? 2 : 3)) err(q.id, `段階がちがう: ${q.prompt}`);
      if (q.step === 3 && !(q.kind === "add" ? x < 10 && y < 10 : x % 10 < y && y < 10)) err(q.id, `くり上がりもくり下がりもない: ${q.prompt}`);
    }
  }
  if (q.word && [...q.answer].length > 8) err(q.id, "答えが8字をこえている");
}
const keys = (set, step) => QUESTIONS.filter((q) => q.set === set && (!step || q.step === step)).map((q) => q.key).sort().join("");
const sorted = (s) => [...s].sort().join("");
for (const set of ["hiragana", "katakana"]) {
  if (keys(set, 1) !== sorted(SEION)) err(set, "清音と「ん」の46字がそろっていない");
  if (keys(set, 2) !== sorted(DAKUON)) err(set, "濁音・半濁音の25字がそろっていない");
}
if (keys("abc") !== "abcdefghijklmnopqrstuvwxyz") err("abc", "26字がそろっていない");
if (keys("romaji") !== sorted(Object.keys(ROMAJI).join(""))) err("romaji", "68字がそろっていない");
for (const step of [1, 2, 3]) for (const kind of ["add", "sub"]) {
  const n = QUESTIONS.filter((q) => q.set === "keisan" && q.step === step && q.kind === kind).length;
  if (n !== [10, 35, 36][step - 1]) err("keisan", `段階${step}の ${kind} の数がちがう: ${n}`);
}
for (const set of ["hiragana", "katakana"]) {
  const words = QUESTIONS.filter((q) => q.set === set && q.step === 3).map((q) => toHira(q.answer)).join("");
  for (const c of "ゃゅょっ") if (!words.includes(c)) err(set, `小さい「${c}」の問題がない`);
}

// --- 音声 ---
const listed = [...read("audio/list.js").matchAll(/"(audio\/[^"]+)"/g)].map((m) => m[1]);
const needed = new Set(QUESTIONS.map((q) => `audio/${q.audio}.mp3`));
const mp3 = fs.readdirSync(path.join(ROOT, "audio")).filter((f) => f.endsWith(".mp3")).map((f) => `audio/${f}`);
for (const f of needed) if (!listed.includes(f)) err("audio/list.js", `問題で使う音声がない: ${f}`);
for (const f of listed) {
  if (!mp3.includes(f)) err("audio/list.js", `一らんにあるファイルがない: ${f}`);
  else if (fs.statSync(path.join(ROOT, f)).size < 2000) err(f, "音声が短すぎる");
}
for (const f of mp3) if (!needed.has(f) || !listed.includes(f)) err(f, "使っていない音声がある");

// --- sw.js の事前キャッシュ一覧と実ファイル(音声は list.js で別に調べる) ---
const block = read("sw.js").match(/PRECACHE\s*=\s*\[([\s\S]*?)\];/)?.[1] || "";
if (!block.includes("...self.AUDIO_FILES")) err("sw.js", "音声の一らんが入っていない");
const cached = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
const actual = ["index.html", "manifest.webmanifest", "version.js"];
for (const d of ["css", "js", "data", "audio", "fonts", "icons"]) {
  for (const f of fs.readdirSync(path.join(ROOT, d))) if (!f.startsWith(".") && /\.(css|js|woff2|png|svg)$/.test(f)) actual.push(`${d}/${f}`);
}
for (const f of cached) if (!fs.existsSync(path.join(ROOT, f))) err("sw.js", `一覧にあるファイルがない: ${f}`);
for (const f of actual) if (!cached.includes(f)) err("sw.js", `一覧にのっていない: ${f}`);

// --- フォントに入っている文字 ---
const have = new Set(read("tools/font-chars.txt"));
const missing = new Set(QUESTIONS.flatMap((q) => [...q.answer, ...q.prompt, ...(q.word || "")]).filter((c) => c !== "□" && !have.has(c)));
if (missing.size) err("fonts", `フォントにない文字がある。npm run font を実行する: ${[...missing].join("")}`);

// --- バージョン番号 ---
const ver = read("version.js").match(/"(.+?)"/)?.[1];
const pkg = JSON.parse(read("package.json")).version;
if (ver !== pkg) err("version.js", `package.json の番号とちがう(${ver} / ${pkg})`);

for (const [set, { name }] of Object.entries(SETS)) console.log(`${name}: ${QUESTIONS.filter((q) => q.set === set).length}問`);
console.log(`音声: ${mp3.length}個`);
if (errors.length) {
  console.error(`\n違反 ${errors.length}件\n` + errors.map((e) => "  " + e).join("\n"));
  process.exit(1);
}
console.log("\n違反 0件");
