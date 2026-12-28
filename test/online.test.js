import { test } from "node:test";
import assert from "node:assert/strict";
import { server } from "../src/local.js";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
async function wait(f) {
  for (let n = 0; n < 500; n++) {
    if (f()) return;
    await delay(10);
  }
  throw Error("wait timed out: " + f);
}
test("two rooms, 8 players + 2 spectators, reconnect, replay and isolation", async (t) => {
  let base = process.env.DT_URL?.replace(/\/+$/, "");
  if (!base) {
    const http = server(":memory:").listen(0, "127.0.0.1");
    await once(http, "listening");
    base = "http://127.0.0.1:" + http.address().port;
    t.after(() => http.close());
  }
  async function connect(k, n) {
    const ws = new WebSocket(base.replace("http", "ws") + "/ws/" + k);
    const c = {
      ws,
      send: (type, data = {}) =>
        ws.send(JSON.stringify({ t: type, v: c.r?.v, ...data })),
    };
    t.after(() => ws.close());
    ws.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (d.error) c.err = d.error;
      else c.r = d;
    };
    await once(ws, "open");
    c.send("join", {
      id: String(n).padStart(32, "0"),
      name: "player" + n,
      watch: n === 5,
    });
    await wait(() => c.r);
    return c;
  }
  async function setup() {
    const k = await (
      await fetch(base + "/api/create", { method: "POST" })
    ).text();
    assert.match(k, /^\d{6}$/);
    const players = [];
    for (let i = 1; i <= 5; i++) players.push(await connect(k, i));
    const sync = (v) => wait(() => players.every((c) => c.r.v === v));
    await sync(5);
    for (let i = 0; i < 4; i++) {
      players[i].send("ready");
      await sync(6 + i);
    }
    assert.equal(players[4].r.game.hand.length, 0);
    assert.equal(new Set(players.flatMap((c) => c.r.game.hand)).size, 108);
    assert.ok(!JSON.stringify(players[0].r).includes("hands"));
    return { k, players, sync };
  }
  const a = await setup(),
    b = await setup();
  assert.notEqual(a.k, b.k);
  const i = a.players[0].r.game.turn,
    c = a.players[i],
    hand = c.r.game.hand;
  c.ws.close();
  await wait(() => !a.players[4].r.players[i].online);
  a.players[i] = await connect(a.k, i + 1);
  assert.deepEqual(a.players[i].r.game.hand, hand);
  const p = a.players[i];
  p.send("play", { cards: [hand[0], hand[0]] });
  await wait(() => p.err);
  p.err = "";
  p.send("play", { cards: [hand[0]] });
  p.send("play", { cards: [hand[0]] });
  await a.sync(10);
  await wait(() => p.err);
  assert.equal(p.r.game.hand.length, 26);
  assert.equal(b.players[0].r.v, 9);
  assert.equal(b.players[0].r.game.last, undefined);
});
