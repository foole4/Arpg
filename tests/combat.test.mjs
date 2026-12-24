import test from "node:test";
import assert from "node:assert/strict";
import { arena, player, tick, journey } from "../combat.js";
const hero = () => player(0, { max: 135, atk: 18 });
test("Arena waits for input, then awards all three waves and a single win", () => {
  const s = arena(0, [hero()]);
  const input = [{ keys: [true, true, false, true] }];
  const rewards = [];
  const step = () => tick(s, input, 1 / 60, (reward) => rewards.push(reward));
  const original = structuredClone(s);
  step();
  assert.deepEqual(s, original);
  s.started = true;
  for (let i = 0; i < 3600; i++) step();
  assert.equal(s.end, "won");
  assert.equal(s.wave, 3);
  assert.equal(rewards.filter((r) => r === "win").length, 1);
  assert.equal(rewards.filter((r) => r === "boss").length, 1);
  assert.equal(rewards.filter((r) => r === "kill").length, 14);
});
test("Dead players cannot move and the party loses when the last player dies", () => {
  const dead = hero();
  dead.hp = 0;
  const s = arena(1, [dead, player(1, { max: 135, atk: 18 })]);
  s.started = true;
  tick(s, [{ x: 1 }, { x: 1 }], 0.04, () => {});
  assert.equal(dead.x, 600);
  assert.ok(s.players[1].x > 634);
  assert.equal(s.end, "");
  s.players[1].hp = 0;
  tick(s, [], 0.04, () => {});
  assert.equal(s.end, "lost");
});
test("Frost uses mana and respects cooldown", () => {
  const s = arena(0, [hero()]);
  s.started = true;
  const cast = () => tick(s, [{ keys: [false, true] }], 0.01, () => {});
  cast();
  assert.equal(s.players[0].mp, 68);
  assert.ok(s.mobs.every((m) => m.frozen > 0));
  cast();
  assert.ok(s.players[0].mp > 68);
});
test("Expedition clears each seal and chest once, then summons the boss", () => {
  const p = hero(),
    s = journey(0, [p]),
    rewards = [];
  const step = () => tick(s, [], 0.02, (r) => rewards.push(r));
  s.started = true;
  for (const target of [...s.chests, ...s.sites]) {
    p.x = target.x;
    p.y = target.y;
    step();
    if (s.active != null) {
      for (const enemy of s.mobs) enemy.hp = 0;
      step();
    }
  }
  assert.equal(s.wave, 3);
  assert.ok(s.mobs.some((m) => m.type === 2));
  for (const m of s.mobs) m.hp = 0;
  step();
  step();
  assert.equal(s.end, "won");
  for (const [kind, count] of [
    ["chest", 6],
    ["seal", 3],
    ["win", 1],
  ])
    assert.equal(rewards.filter((r) => r === kind).length, count);
});
test("Healer only heals nearby living allies", () => {
  const party = Array.from({ length: 4 }, (_, i) =>
    player(i, { max: 100, atk: 12, role: 2 }),
  );
  const s = journey(1, party);
  s.started = true;
  party[1].hp = party[2].hp = 10;
  party[3].hp = 0;
  party[2].x += 500;
  tick(s, [{ keys: [false, true] }], 0.02, () => {});
  assert.deepEqual(
    party.map((p) => p.hp),
    [100, 38, 10, 0],
  );
});
