// 音声を作る: npm run audio [-- エンジンのURL]
// 足りない音声だけを作る。全部作りなおすときは -- --all をつける。
// 先に VOICEVOX エンジンを起動しておく。ffmpeg も使う。
// 読みが問題データとちがうときは、書き出さずに止まる。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { QUESTIONS, toKata } from "../data/questions.js";
import { SPEAK } from "./voice-words.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "audio");
const ALL = process.argv.includes("--all");
const ENGINE = process.argv.slice(2).find((a) => a.startsWith("http")) || "http://127.0.0.1:50021";
const SPEAKER = "冥鳴ひまり";

const api = async (method, url, body) => {
  const res = await fetch(ENGINE + url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${await res.text()}`);
  return res;
};
const speakers = await (await api("GET", "/speakers")).json();
const style = speakers.find((s) => s.name === SPEAKER).styles.find((s) => s.name === "ノーマル").id;

// 発音に直してくらべる。のばす音と、同じ音の字をそろえる
const VOWEL = { ア: "アカサタナハマヤラワガザダバパャァ", イ: "イキシチニヒミリギジビピィ", ウ: "ウクスツヌフムユルグズブプュゥヴ", エ: "エケセテネヘメレゲゼデベペェ", オ: "オコソトノホモヨロヲゴゾドボポョォ" };
const vowelOf = (c) => Object.keys(VOWEL).find((v) => VOWEL[v].includes(c));
function sound(kana) {
  let out = "";
  for (const c of toKata(kana).replace(/[ 、]/g, "").replace(/ヂ/g, "ジ").replace(/ヅ/g, "ズ").replace(/ヲ/g, "オ")) {
    const v = vowelOf(out.at(-1));
    const prev = out.replace(/ー+$/, "").at(-1);
    const pv = vowelOf(prev);
    if (c === "ー" || (v || out.at(-1) === "ー") && ((c === "ウ" && (pv === "オ" || pv === "ウ")) || (c === "イ" && pv === "エ") || c === pv)) out += "ー";
    else out += c;
  }
  return out;
}
const morasOf = (phrases) => phrases.flatMap((p) => p.moras).map((m) => m.text).join("");

async function phrasesFor(text, expected, isKana = false) {
  const p = await (await api("POST", `/accent_phrases?speaker=${style}&is_kana=${isKana}&text=${encodeURIComponent(text)}`)).json();
  const got = morasOf(p);
  if (sound(got) !== sound(expected)) throw new Error(`読みがちがう: ${text} → ${got}(正しくは ${toKata(expected)})`);
  return p;
}
const PAUSE = (sec) => ({ text: "、", consonant: null, consonant_length: null, vowel: "pau", vowel_length: sec, pitch: 0 });

// 1字だけの音。短すぎて聞きとれないので、少しのばす
async function letter(kana) {
  const k = sound(kana);
  const p = await phrasesFor(`${k}'`, k, true);
  for (const m of p[0].moras) m.vowel_length = Math.max(m.vowel_length * 1.5, 0.24);
  return p;
}
// 式の数の読み
const ONES = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
const numberName = (n) => (n >= 10 ? "じゅう" : "") + ONES[n % 10];

async function makePhrases(q) {
  if (q.set === "keisan") {
    const [x, y] = q.terms.map(numberName);
    // 助詞の「は」は「わ」と読む
    return phrasesFor(`${q.terms[0]}${q.kind === "add" ? "足す" : "引く"}${q.terms[1]}は`, `${x}${q.kind === "add" ? "たす" : "ひく"}${y}わ`);
  }
  if (q.audio.startsWith("hi-")) {
    const word = await phrasesFor(`${SPEAK[q.word] || q.word}の`, `${q.word}の`);
    word.at(-1).pause_mora = PAUSE(0.35);
    return [...word, ...(await letter(q.answer))];
  }
  if (q.word) return phrasesFor(SPEAK[q.word] || q.word, q.word);
  if (q.set === "abc") {
    // アルファベットの名前は、はじめを高く読む。「ダブリュー」などは2つ目まで高い
    const k = toKata(q.prompt);
    const accent = { W: "ダ'ブリュー", X: "エ'ッ_クス" }[q.answer[0]] || k.replace(/^(.[ァィゥェォャュョ]?)/, "$1'");
    // かな書きの入力では「ー」を使えないので、母音に直して渡す
    const plain = [...accent].reduce((a, c) => a + (c === "ー" ? vowelOf(a.replace(/'$/, "").at(-1)) : c), "");
    return phrasesFor(plain, k, true);
  }
  return letter(q.key);
}

const jobs = new Map();
for (const q of QUESTIONS) if (!jobs.has(q.audio)) jobs.set(q.audio, q);
const errors = [];
const plans = [];
for (const [name, q] of jobs) {
  if (!ALL && fs.existsSync(path.join(OUT, `${name}.mp3`))) continue;
  try { plans.push([name, await makePhrases(q)]); } catch (e) { errors.push(`${name}: ${e.message}`); }
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith(".mp3") && (ALL || !jobs.has(f.slice(0, -4)))) fs.unlinkSync(path.join(OUT, f));
let bytes = 0;
for (const [name, accent_phrases] of plans) {
  const query = { accent_phrases, speedScale: 0.88, pitchScale: 0, intonationScale: 1.1, volumeScale: 1, prePhonemeLength: 0.1, postPhonemeLength: 0.15,
    pauseLength: null, pauseLengthScale: 1, outputSamplingRate: 24000, outputStereo: false };
  const wav = Buffer.from(await (await api("POST", `/synthesis?speaker=${style}`, query)).arrayBuffer());
  const file = path.join(OUT, `${name}.mp3`);
  // 音の大きさをそろえ、作者名などの付け足しの情報は入れない
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "24000", "-ac", "1", "-b:a", "48k", "-map_metadata", "-1", "-write_xing", "0", "-id3v2_version", "0", file], { input: wav });
  bytes += fs.statSync(file).size;
}
const names = [...jobs.keys()].sort();
fs.writeFileSync(path.join(OUT, "list.js"), `// 音声ファイルの一らん。npm run audio が書き出す\nself.AUDIO_FILES = ${JSON.stringify(names.map((n) => `audio/${n}.mp3`), null, 1)};\n`);
console.log(`全部で${names.length}個。今回作ったのは${plans.length}個、${Math.round(bytes / 1024)}KB`);
