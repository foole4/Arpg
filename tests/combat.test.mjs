import test from "node:test";
import assert from "node:assert/strict";
import { create, login, command, view, step } from "../combat.js";
function setup() {
  const w = create(),
    a = login(w, "a"),
    b = login(w, "b");
  const doIt = (p, op, i, value) => command(w, p, { op, i, value });
  return { w, a, b, doIt };
}
test("Buyout transfers exactly one item and credits an offline seller once", () => {
  const { w, a, b, doIt } = setup();
  doIt(a, "sell", 1, 27);
  a.online = false;
  const order = w.orders[0];
  doIt(b, "buy", order.id);
  doIt(b, "buy", order.id);
  assert.deepEqual([a.coins, b.coins, a.bag[1], b.bag[1]], [117, 63, 0, 2]);
});
test("Fixed nodes respawn, crafting consumes materials, weapon changes abilities", () => {
  const { w, a, doIt } = setup();
  doIt(a, "travel", 2);
  const s = w.areas[a.area];
  s.mobs = [];
  for (const n of s.nodes.slice(0, 2)) {
    a.x = n.x;
    a.y = n.y;
    doIt(a, "gather");
    doIt(a, "gather");
  }
  assert.equal(a.bag[8], 2);
  for (let i = 0; i < 400; i++) step(w, 0.05);
  assert.equal(s.nodes[0].wait, 0);
  doIt(a, "travel", 0);
  doIt(a, "craft", 0);
  doIt(a, "equip", 1);
  assert.deepEqual([a.bag[8], a.bag[9], a.bag[0], a.role], [1, 0, 2, 1]);
});
test("Instanced dungeons split and reunite by party", () => {
  const { w, a, b, doIt } = setup();
  for (const p of [a, b]) {
    doIt(p, "travel", 2);
    doIt(p, "travel", 5);
  }
  assert.notEqual(a.area, b.area);
  doIt(b, "travel", 2);
  doIt(b, "join", a.id);
  doIt(b, "travel", 5);
  assert.equal(view(w, a).players.length, 2);
});
test("PvP drops all carried items, protects vault and mastery", () => {
  const { w, a, b, doIt } = setup();
  doIt(b, "store", 2);
  b.xp[0] = 10;
  for (const p of [a, b]) {
    doIt(p, "travel", 2);
    doIt(p, "travel", 4);
  }
  b.hp = 3;
  b.immune = 0;
  command(w, a, { op: "input", x: 0, y: 0, keys: [true] });
  step(w, 0.05);
  assert.equal(b.hp, 3.2);
  b.faction = 1;
  a.cd[0] = 0;
  step(w, 0.05);
  assert.equal(b.zone, 1);
  assert.equal(b.coins, 0);
  assert.equal(a.coins, 180);
  assert.equal(a.bag[0], 1);
  assert.equal(b.banks[0][2], 1);
  assert.equal(b.xp[0], 10);
  assert.deepEqual(b.gear, [-1, -1, -1]);
});
