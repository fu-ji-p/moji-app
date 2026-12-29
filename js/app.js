// 画面の切りかえとイベント
import { QUESTIONS, SETS } from "../data/questions.js";
import { createQuiz, poolOf } from "./quiz.js";
import { applyResults, countMistakes, createReview, emptyMistakes, listMistakes, pruneMistakes, willClear } from "./mistakes.js";
import { load, save } from "./storage.js";
import { play, preload, stop } from "./sound.js";
import { applyUpdate, checkUpdate, initPwa, isIOS, isStandalone, promptInstall } from "./pwa.js";

const $ = (s) => document.querySelector(s);
const MODE_NAME = { write: "かく", read: "よむ" };
const NUMBERS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const DEFAULTS = { set: "hiragana", step: "1", format: "write", count: 5 };
const CHOICES = {
  set: Object.keys(SETS),
  step: ["1", "2", "3", "all"],
  format: ["write", "read", "mixed"],
  count: [5, 10, 20],
};
const GUIDE = {
  write: "かみに ばんごうと こたえを かこう",
  read: "こえに だして よもう",
  mixed: "「かく」は かみに かこう。「よむ」は こえに だそう",
};

let screen = "";
let settings = loadSettings();
let mistakes = pruneMistakes(load("mistakes", null), QUESTIONS.map((q) => q.id));
let session = null; // { items: [{ question, mode }], wrong: Set(番号), review: 復習かどうか }
let canInstall = false;

function loadSettings() {
  const s = { ...DEFAULTS, ...load("settings", {}) };
  for (const k of Object.keys(DEFAULTS)) if (!CHOICES[k].includes(s[k])) s[k] = DEFAULTS[k];
  return s;
}
// ABC には段階がないので、いつも全部から出す
const stepOf = (s) => (SETS[s.set].steps.length ? s.step : "all");
// 計算は答えを紙に書く形だけ
const formatOf = (s) => (SETS[s.set].writeOnly ? "write" : s.format);

function el(tag, className, ...children) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}

function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

// ---- 画面の切りかえ ----
function show(name) {
  stop();
  screen = name;
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== name;
  scrollTo(0, 0);
  if (name === "home") renderHome();
  else {
    // スマホの「もどる」でアプリごと閉じないように、履歴を1つ積む
    if (!history.state?.inner) history.pushState({ inner: true }, "");
    $(`#${name} [tabindex="-1"]`)?.focus({ preventScroll: true });
  }
  keepAwake(name === "quiz");
}

addEventListener("popstate", () => {
  if (screen === "home") return;
  if (screen === "about") { show("home"); return; }
  history.pushState({ inner: true }, "");
  if ($("#dialog").open) return;
  if (screen === "answer") finish(() => show("home"));
  else quit();
});

let resolveDialog = null;
function ask(text) {
  const d = $("#dialog");
  $("#dialog-text").textContent = text;
  d.showModal();
  return new Promise((r) => { resolveDialog = r; });
}
function closeDialog(answer) {
  $("#dialog").close();
  resolveDialog?.(answer);
  resolveDialog = null;
}
$("#dialog-yes").addEventListener("click", () => closeDialog(true));
$("#dialog-no").addEventListener("click", () => closeDialog(false));
$("#dialog").addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(false); });

// ---- 画面が自動で消えないようにする ----
let wakeLock = null;
let wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  try {
    if (on && !wakeLock && document.visibilityState === "visible") {
      const lock = await navigator.wakeLock?.request("screen");
      if (!lock) return;
      if (!wantAwake) { lock.release(); return; }
      wakeLock = lock;
      lock.addEventListener("release", () => { wakeLock = null; });
    } else if (!on) {
      await wakeLock?.release();
    }
  } catch { /* 使えない端末では何もしない */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") stop();
  else if (wantAwake) keepAwake(true);
});

// ---- ホーム ----
function renderHome() {
  for (const k of ["set", "step", "format", "count"]) {
    $(`#settings [name="${k}"][value="${settings[k]}"]`).checked = true;
  }
  const { steps, writeOnly } = SETS[settings.set];
  $("#format-area").hidden = !!writeOnly;
  $("#step-area").hidden = !steps.length;
  steps.forEach((name, i) => { $(`#step-${i + 1}`).textContent = name; });
  const n = poolOf(QUESTIONS, settings.set, stepOf(settings)).length;
  $("#pool-note").hidden = n >= settings.count;
  $("#pool-note").textContent = `ここは ぜんぶで ${n}もんです`;

  const m = countMistakes(mistakes);
  $("#review-button").disabled = m === 0;
  $("#review-button").textContent = m ? `ふくしゅう ${m}もん` : "ふくしゅうは ありません";
  $("#install-area").hidden = isStandalone() || !(canInstall || isIOS());
}
$("#settings").addEventListener("change", (e) => {
  const { name, value } = e.target;
  settings = { ...settings, [name]: name === "count" ? Number(value) : value };
  save("settings", settings);
  renderHome();
});
$("#settings").addEventListener("submit", (e) => e.preventDefault());

// ---- 問題 ----
function startSession(items, review) {
  session = { items, review, wrong: new Set() };
  preload(items.map((x) => x.question.audio));
  $("#quiz-list").replaceChildren(...items.map(renderQuestion));
  const modes = new Set(items.map((x) => x.mode));
  $("#quiz-guide").textContent = GUIDE[modes.size > 1 ? "mixed" : [...modes][0]];
  for (const e of document.querySelectorAll(".review-label")) e.hidden = !review;
  show("quiz");
}
function startNew() {
  const quiz = createQuiz({ ...settings, step: stepOf(settings), format: formatOf(settings) }, QUESTIONS, load("seen", {}) || {});
  save("seen", quiz.seen);
  startSession(quiz.items, false);
}
function startReview() {
  const items = createReview(mistakes, QUESTIONS, settings.count);
  if (items.length) startSession(items, true);
  else show("home");
}

function numberCell(i, mode) {
  return el("div", "num", el("b", "", NUMBERS[i]), el("span", "mode", MODE_NAME[mode]));
}
function soundButton(name, label) {
  const b = el("button", "sound");
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="body" d="M7 18h8l11-9v30l-11-9H7z"/><path d="M32 17c4 4 4 10 0 14m5-20c8 7 8 19 0 26"/></svg>';
  b.addEventListener("click", async () => {
    b.classList.add("playing");
    const ok = await play(name, () => b.classList.remove("playing"));
    if (!ok) $("#sound-error").hidden = false;
  });
  return b;
}
function picture(q) {
  const e = el("span", "picture", q.emoji);
  e.setAttribute("aria-hidden", "true");
  return e;
}
// 「5まで」の計算は、りんごを数えて考えられるようにする。引き算は、へる分に線を引く
function apples({ kind, terms: [x, y] }) {
  const group = (n, gone = 0) => el("span", "", ...Array.from({ length: n }, (_, i) => el("i", i >= n - gone ? "gone" : "", "🍎")));
  const e = el("div", "apples", ...(kind === "add" ? [group(x), group(y)] : [group(x, y)]));
  e.setAttribute("aria-hidden", "true");
  return e;
}
const fullText = (q) => (q.set === "keisan" ? q.prompt.replace("□", q.answer) : q.set === "hiragana" ? q.word : q.prompt);
const isLatin = (q) => q.set === "abc" || q.set === "romaji";

// 「ひらがなの1字」は □ の入ったことば、小さい字のことばは字数分のます、ほかは読みを見せる
function writePrompt(q) {
  if (q.set === "hiragana" && !q.prompt) return el("span", "boxes", ...[...q.answer].map(() => el("i")));
  const parts = q.prompt.split(/(□)/).filter(Boolean).map((t) => (t === "□" ? el("i", "blank") : t));
  return el("span", q.set === "keisan" ? "sentence calc" : "sentence", ...parts);
}
function renderQuestion({ question: q, mode }, i) {
  const body = mode === "read"
    ? el("div", "prompt", el("span", "letters", q.answer))
    : el("div", "prompt", soundButton(q.audio, `${i + 1}ばんの おと`), ...(q.emoji ? [picture(q)] : []), writePrompt(q),
      ...(q.set === "keisan" && q.step === 1 ? [apples(q)] : []));
  return el("li", "", numberCell(i, mode), body);
}

async function quit() {
  if (await ask("やめて おうちに もどる?")) show("home");
}

// ---- 答え合わせ ----
function showAnswers() {
  session.wrong.clear();
  $("#answer-list").replaceChildren(...session.items.map(renderAnswer));
  $("#retry-wrong").hidden = true;
  show("answer");
}
function renderAnswer({ question: q, mode }, i) {
  const model = isLatin(q) ? el("span", "lines", q.answer) : el("span", "masu", ...[...q.answer].map((c) => el("span", "", c)));
  model.setAttribute("role", "img");
  model.setAttribute("aria-label", q.answer);
  const hint = el("div", "hint", soundButton(q.audio, `${i + 1}ばんの おと`),
    ...(q.emoji ? [picture(q)] : []),
    el("span", "word", fullText(q)));

  const button = el("button", "wrong-btn", el("span", "mark", "×"), "まちがえた");
  button.type = "button";
  button.setAttribute("aria-label", `${i + 1}ばんを まちがえた`);
  const clear = el("span", "clear-mark", "2かい できたね!");
  const li = el("li", "", numberCell(i, mode), el("div", "", el("div", "reply", model, button), hint, clear));

  const paint = () => {
    const wrong = session.wrong.has(i);
    button.setAttribute("aria-pressed", String(wrong));
    li.classList.toggle("wrong", wrong);
    clear.hidden = !willClear(mistakes, q.id, mode, wrong);
    $("#retry-wrong").hidden = session.wrong.size === 0;
  };
  button.addEventListener("click", () => {
    if (!session.wrong.delete(i)) session.wrong.add(i);
    paint();
  });
  paint();
  return li;
}

// その回の結果を確定して保存してから、次へ進む
function finish(next) {
  const results = session.items.map((x, i) => ({ id: x.question.id, mode: x.mode, wrong: session.wrong.has(i) }));
  mistakes = applyResults(mistakes, results, today());
  save("mistakes", mistakes);
  next();
}

// ---- おとなのひとへ ----
function renderMistakes() {
  const list = listMistakes(mistakes, QUESTIONS);
  $("#clear-button").hidden = list.length === 0;
  if (!list.length) {
    $("#mistake-list").replaceChildren(el("p", "", "間違えた問題はありません"));
    return;
  }
  const row = (tag, cells) => el("tr", "", ...cells.map((c) => el(tag, "", c)));
  const body = list.map(({ question: q, mode, wrong }) => {
    const tr = row("td", [q.set === "keisan" ? fullText(q) : q.answer, SETS[q.set].name, MODE_NAME[mode], `${wrong}回`]);
    tr.children[0].className = "k";
    return tr;
  });
  $("#mistake-list").replaceChildren(el("table", "mistakes",
    el("thead", "", row("th", ["答え", "範囲", "形", "間違えた回数"])), el("tbody", "", ...body)));
}

const UPDATE_TEXT = {
  ready: "新しいバージョンがあります。切りかえます。",
  latest: "最新版です。",
  error: "確かめられませんでした。電波のあるところで、もう一度押してください。",
};
async function manualUpdate() {
  const status = $("#update-status");
  status.textContent = "確かめています…";
  const result = await checkUpdate();
  status.textContent = UPDATE_TEXT[result];
  if (result === "ready") applyUpdate();
}

// ---- ボタン ----
const actions = {
  start: startNew,
  review: startReview,
  about: () => { renderMistakes(); $("#update-status").textContent = ""; show("about"); },
  "back-home": () => show("home"),
  quit,
  "show-answers": async () => { if (await ask("ぜんぶ できた?")) showAnswers(); },
  again: () => finish(() => startSession(session.items, session.review)),
  "retry-wrong": () => finish(() => startSession(session.items.filter((_, i) => session.wrong.has(i)), session.review)),
  next: () => finish(session.review ? startReview : startNew),
  home: () => finish(() => show("home")),
  install: async () => {
    if (canInstall) { canInstall = false; await promptInstall(); renderHome(); return; }
    actions.about();
    $("#install-guide").scrollIntoView();
  },
  "apply-update": applyUpdate,
  "check-update": manualUpdate,
  clear: async () => {
    if (!(await ask("復習リストを空にしますか?"))) return;
    mistakes = emptyMistakes();
    save("mistakes", mistakes);
    renderMistakes();
  },
};
document.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act) actions[act]();
});

for (const e of document.querySelectorAll(".version")) e.textContent = `v${self.APP_VERSION}`;
save("mistakes", mistakes);
$("#install-guide").hidden = isStandalone();
history.replaceState({ inner: false }, "");
show("home");
initPwa({
  onUpdateReady: () => { $("#update-banner").hidden = false; },
  onInstallable: (ok) => { canInstall = ok; if (screen === "home") renderHome(); },
});
