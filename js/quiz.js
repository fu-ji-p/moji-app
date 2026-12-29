// 出題のしくみ。DOM と localStorage には触らない

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 範囲としぼりこみに合う問題。step は "all" / "1" / "2" / "3"
export const poolOf = (questions, set, step = "all") =>
  questions.filter((q) => q.set === set && (step === "all" || q.step === Number(step)));

// 足し算と引き算のように kind のある問題は、残りの多いほうから順に取って、かたよらないように並べる
function balance(list) {
  const groups = new Map();
  for (const q of list) groups.set(q.kind, [...(groups.get(q.kind) || []), q]);
  if (groups.size < 2) return list;
  const rest = [...groups.values()];
  return list.map(() => rest.reduce((a, b) => (b.length > a.length ? b : a)).shift());
}

// n 問選ぶ。まだ出していない問題(seen にないもの)を優先し、1回の出題で同じ字を重ねない。
// 範囲の問題が n より少ないときは、ある分だけ返す。
// 戻り値の seen が次回に使う記録。出し切ったら新しい一巡として数えなおす。
export function pickFrom(pool, n, seen = [], rng = Math.random) {
  const seenSet = new Set(seen);
  const mixed = shuffle(pool, rng);
  const used = new Set();
  const picked = [];
  for (const q of [...balance(mixed.filter((x) => !seenSet.has(x.id))), ...balance(mixed.filter((x) => seenSet.has(x.id)))]) {
    if (picked.length >= n) break;
    if (used.has(q.key)) continue;
    used.add(q.key);
    picked.push(q);
  }
  const ids = new Set(pool.map((q) => q.id));
  const next = new Set([...seen.filter((id) => ids.has(id)), ...picked.map((q) => q.id)]);
  const finished = next.size >= ids.size;
  return { picked, seen: finished ? picked.filter((q) => seenSet.has(q.id)).map((q) => q.id) : [...next] };
}

export function pickMode(format, rng = Math.random) {
  if (format === "mixed") return rng() < 0.5 ? "write" : "read";
  return format === "read" ? "read" : "write";
}

// settings: { set, step, format: "write"|"read"|"mixed", count }
// seen: { "hiragana:1": [出した id] }
export function createQuiz(settings, questions, seen = {}, rng = Math.random) {
  const { set, step, format, count } = settings;
  const key = `${set}:${step}`;
  const r = pickFrom(poolOf(questions, set, step), count, seen[key], rng);
  const items = shuffle(r.picked, rng).map((question) => ({ question, mode: pickMode(format, rng) }));
  return { items, seen: { ...seen, [key]: r.seen } };
}
