import { test } from "node:test";
import assert from "node:assert/strict";
import { shapes, beats, deal } from "../src/cards.ts";
import {
  fresh,
  settle,
  prepareTribute,
  play,
  start,
  returns,
  giveBack,
} from "../src/game.ts";
const opts = (...c) => shapes(c, 5);
test("return by printed rank and optional wildcard flush", () => {
  const g = start(5);
  g.hands[0] = [20, 21, 32, 36, 53];
  g.tribute = [{ from: 1, to: 0, give: 52 }];
  assert.deepEqual(returns(g, 0), [20, 21, 32]);
  assert.deepEqual(
    new Set(opts(4, 8, 12, 16, 21).map((x) => x.kind)),
    new Set(["顺子", "同花顺"]),
  );
});
test("108 distinct physical cards", () => {
  let h = deal(5);
  assert.deepEqual(
    h.map((a) => a.length),
    [27, 27, 27, 27],
  );
  assert.equal(new Set(h.flat()).size, 108);
});
test("low ace, pairs, plates, invalid wrap", () => {
  assert.equal(opts(48, 1, 4, 8, 12)[0].value, 0);
  assert.equal(opts(48, 49, 0, 1, 4, 5)[0].kind, "三连对");
  assert.equal(opts(48, 49, 50, 0, 1, 2)[0].kind, "钢板");
  assert.equal(opts(36, 40, 44, 48, 0).length, 0);
});
test("wild alternatives, pair of jokers as attachment", () => {
  assert.equal(opts(21, 4, 9, 12, 16).length, 2);
  assert.equal(opts(21, 52).length, 0);
  assert.equal(opts(0, 1, 2, 52, 106)[0].kind, "三带二");
  assert.equal(opts(0, 1, 2, 52, 21).length, 0);
  assert.equal(opts(21, 75, 0, 1, 2, 3, 54, 55, 56, 57)[0].tier, 10);
});
test("bomb hierarchy", () => {
  const a = [
    opts(0, 1, 2, 3, 54),
    opts(4, 8, 12, 16, 20),
    opts(0, 1, 2, 3, 54, 55),
    opts(52, 53, 106, 107),
  ];
  for (let i = 1; i < a.length; i++) assert.ok(beats(a[i][0], a[i - 1][0]));
});
test("re-entry after passing, catch wind", () => {
  const g = start(5);
  g.turn = 0;
  g.hands = [
    [0, 1],
    [4, 5],
    [8, 9],
    [12, 13],
  ];
  play(g, 0, [0]);
  play(g, 1, []);
  play(g, 2, [8]);
  play(g, 3, []);
  play(g, 0, []);
  play(g, 1, []);
  play(g, 2, [9]);
  for (const i of [3, 0, 1]) play(g, i, []);
  assert.equal(g.turn, 0);
  assert.equal(g.note, "队友接风");
});
test("equal double tribute and resistance", () => {
  const g = start(5);
  g.hands = [[0], [52, 4], [1], [106, 6]];
  prepareTribute(g, [0, 2, 3, 1]);
  assert.equal(g.turn, 1);
  giveBack(g, 0, 0);
  giveBack(g, 2, 1);
  assert.equal(g.hands[0][0], 52);
  const b = start(5);
  b.hands = [[0], [53, 4], [1], [107, 6]];
  prepareTribute(b, [0, 2, 3, 1]);
  assert.equal(b.turn, 0);
  assert.equal(b.tribute.length, 0);
});
test("A twice failed then win or demotion", () => {
  const s = fresh();
  s.levels[0] = 12;
  for (let n = 0; n < 2; n++) settle(s, [0, 1, 3, 2], 0);
  assert.equal(s.fails[0], 2);
  const b = structuredClone(s);
  settle(s, [0, 1, 2, 3], 0);
  assert.equal(s.champ, 0);
  settle(b, [1, 3, 2, 0], 0);
  assert.equal(b.levels[0], 0);
});
test("100 complete hands with returns, no dead turns", () => {
  let last = [];
  for (let n = 0; n < 100; n++) {
    const g = start(n % 13, last);
    for (const t of g.tribute) giveBack(g, t.to, returns(g, t.to)[0]);
    assert.equal(new Set(g.hands.flat()).size, 108);
    for (let steps = 0; g.turn >= 0; steps++) {
      assert.ok(steps < 500);
      play(g, g.turn, g.last ? [] : [g.hands[g.turn][0]]);
    }
    assert.equal(new Set(g.order).size, 4);
    last = g.order;
  }
});
