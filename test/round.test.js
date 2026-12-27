import { test } from "node:test";
import assert from "node:assert/strict";
import { create, join, act, project } from "../src/room.ts";
test("play through settlement, second deal and tribute via room commands", () => {
  const r = create(),
    ids = [1, 2, 3, 4].map((x) => String(x).repeat(32)),
    online = new Set(ids);
  ids.forEach((id, i) => join(r, { id, name: "player" + i }));
  function send(i, t, data = {}) {
    act(r, ids[i], { v: r.v, t, ...data }, online);
  }
  ids.forEach((_, i) => send(i, "ready"));
  const g = r.g;
  for (let n = 0; g.turn !== -1; n++) {
    assert.ok(n < 500);
    const i = g.turn;
    if (g.last) send(i, "pass");
    else send(i, "play", { cards: [g.hands[i][0]] });
  }
  assert.equal(r.history.length, 1);
  const winner = g.order[0] % 2;
  assert.equal(r.score.levels[winner], r.history[0].step);
  ids.forEach((_, i) => send(i, "ready"));
  for (const t of r.g.tribute)
    send(t.to, "return", {
      card: project(r, ids[t.to], online).game.allowed[0],
    });
  send(r.g.turn, "play", { cards: [r.g.hands[r.g.turn][0]] });
  assert.ok(r.g.last);
});
