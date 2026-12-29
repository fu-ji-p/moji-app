import test from "node:test";
import assert from "node:assert/strict";
import { createQuiz, pickFrom, poolOf } from "../js/quiz.js";
import { QUESTIONS, SETS } from "../data/questions.js";

const base = { set: "hiragana", step: "1", format: "write", count: 5 };
const quiz = (s, seen) => createQuiz({ ...base, ...s }, QUESTIONS, seen);
const RANGES = Object.entries(SETS).flatMap(([set, { steps }]) => ["all", ...steps.map((_, i) => String(i + 1))].map((step) => ({ set, step })));

test("全範囲・全問題数で、指定した数(足りなければある分)が返り、同じ字が重ならない", () => {
  assert.equal(RANGES.length, 17);
  for (const r of RANGES) {
    const pool = poolOf(QUESTIONS, r.set, r.step);
    for (const count of [5, 10, 20]) {
      let seen = {};
      for (let i = 0; i < 20; i++) {
        const { items, seen: next } = quiz({ ...r, count }, seen);
        seen = next;
        assert.equal(items.length, Math.min(count, pool.length), JSON.stringify(r));
        assert.equal(new Set(items.map((x) => x.question.key)).size, items.length);
        assert.ok(items.every((x) => pool.includes(x.question)));
      }
    }
  }
});

test("どの範囲でも、全問題が一巡のうちに出る", () => {
  for (const r of RANGES) {
    const pool = poolOf(QUESTIONS, r.set, r.step);
    const got = new Set();
    let seen = {};
    for (let i = 0; i < Math.ceil(pool.length / 5); i++) {
      const { items, seen: next } = quiz(r, seen);
      seen = next;
      items.forEach((x) => got.add(x.question.id));
    }
    assert.equal(got.size, pool.length, JSON.stringify(r));
  }
});

test("未出題を優先し、出し切ると一巡しなおす", () => {
  const pool = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, key: `k${i}` }));
  const a = pickFrom(pool, 5), b = pickFrom(pool, 5, a.seen), c = pickFrom(pool, 5, b.seen);
  const first = [...a.picked, ...b.picked];
  assert.equal(new Set(first).size, 10);
  for (const q of pool) if (!first.includes(q)) assert.ok(c.picked.includes(q));
  assert.equal(c.seen.length, 3);
  assert.deepEqual(pickFrom(pool.slice(0, 5), 5).seen, []);
});

test("足し算と引き算は、どの段階・問題数でも、毎回ほぼ半分ずつ出る", () => {
  for (const step of ["1", "2", "3", "all"]) for (const count of [5, 10, 20]) {
    let seen = {};
    for (let i = 0; i < 50; i++) {
      const { items, seen: next } = quiz({ set: "keisan", step, count }, seen);
      seen = next;
      const add = items.filter((x) => x.question.kind === "add").length;
      assert.ok(Math.abs(add - (count - add)) <= 2, `段階${step} ${count}問のうち足し算 ${add}`);
    }
  }
});

test("形の設定どおりに出る。「りょうほう」は半分ずつ", () => {
  assert.ok(quiz({ format: "write" }).items.every((x) => x.mode === "write"));
  assert.ok(quiz({ format: "read" }).items.every((x) => x.mode === "read"));
  let write = 0;
  for (let i = 0; i < 200; i++) write += quiz({ format: "mixed", count: 20 }).items.filter((x) => x.mode === "write").length;
  assert.ok(write > 1800 && write < 2200, `かくの数 ${write} / 4000`);
});
