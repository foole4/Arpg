export const maps = [
  ["Пепельный двор", "Руины цитадели", 0],
  ["Багровый склеп", "Ускоренные враги", -38],
  ["Ледяной бастион", "Маги стреляют чаще", 165],
  ["Предел теней", "Двойные стражи", 260],
];
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const limit = (x) => clamp(x, 125, 1075);
export function player(id, stats) {
  return {
    id,
    x: 600 + id * 34,
    y: 600,
    face: 1,
    cd: [0, 0, 0, 0],
    ...stats,
    hp: stats.max,
    mp: 100,
    immune: 0,
    walk: false,
  };
}
export function arena(tier, players) {
  const state = {
    players,
    tier,
    wave: 1,
    mobs: [],
    shots: [],
    fx: [],
    started: false,
    end: "",
    wait: 0,
  };
  spawn(state);
  return state;
}
function spawn(s) {
  const t = s.tier,
    w = s.wave;
  function enemy(x, y, type) {
    const hp = Math.round(
      [49, 42, 320][type] *
        (1 + t * 0.62) *
        (1 + 0.45 * (s.players.length - 1)),
    );
    s.mobs.push({
      x,
      y,
      hp,
      max: hp,
      type,
      cd: 1 + Math.random(),
      frozen: 0,
      face: x > 600 ? -1 : 1,
      wind: 0,
    });
  }
  if (w === 1) {
    for (const [x, y, t] of [
      [-144, -87, 0],
      [152, -69, 0],
      [-164, 107, 0],
      [125, 127, 0],
      [-119, -163, 1],
    ])
      enemy(600 + x, 600 + y, t);
  } else {
    if (w === 3) {
      enemy(600, 346, 2);
      if (t === 3) enemy(600, 854, 2);
    }
    const count = w === 2 ? 7 + t : 2 + t;
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count;
      enemy(
        600 + 300 * Math.cos(a),
        600 + 280 * Math.sin(a),
        i % 3 === 1 ? 1 : 0,
      );
    }
  }
}
function nearest(from, list) {
  return list.reduce(
    (best, a) => (!best || distance(from, a) < distance(from, best) ? a : best),
    null,
  );
}
function move(a, dx, dy) {
  a.x = limit(a.x + dx);
  a.y = limit(a.y + dy);
  if (Math.abs(dx) > 0.01) a.face = Math.sign(dx);
}
function effect(s, p, type, time = 0.36, extra = {}) {
  s.fx.push({ x: p.x, y: p.y, type, left: time, time, ...extra });
}
function hurt(s, p, dmg) {
  if (p.immune > 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.immune = 0.32;
  effect(s, p, "text", 0.6, { label: "−" + dmg, color: "#ff7968" });
}
function hit(s, m, damage) {
  m.hp -= damage;
  effect(s, m, "text", 0.54, { label: damage, color: "#ffeab5" });
}
function act(s, p, input, dt) {
  p.cd = p.cd.map((c) => Math.max(0, c - dt));
  p.immune -= dt;
  p.mp = Math.min(100, p.mp + dt * 9);
  let { x = 0, y = 0, keys = [] } = input;
  const target = nearest(
    p,
    s.mobs.filter((m) => m.hp > 0),
  );
  const dir = target ? angle(p, target) : p.face === 1 ? 0 : Math.PI;
  const range = target ? distance(p, target) : Infinity;
  if (!x && !y && keys[0] && target && range > 74) {
    x = Math.cos(dir);
    y = Math.sin(dir);
  }
  p.walk = !!(x || y);
  move(p, x * dt * 188, y * dt * 188);
  if (keys[2] && !p.cd[2]) {
    const a = p.walk ? Math.atan2(y, x) : dir;
    effect(s, p, "dash", 0.33, { a });
    move(p, Math.cos(a) * 146, Math.sin(a) * 146);
    p.immune = 0.46;
    p.cd[2] = 2.4;
  }
  if (keys[3] && !p.cd[3] && p.hp < p.max) {
    p.hp = Math.min(p.max, p.hp + Math.ceil(p.max * 0.48));
    p.cd[3] = 11;
    effect(s, p, "heal", 0.55);
  }
  if (keys[1] && !p.cd[1] && p.mp >= 32) {
    p.mp -= 32;
    p.cd[1] = 3.8;
    effect(s, p, "ice", 0.52);
    for (const m of s.mobs)
      if (distance(p, m) < 215) {
        m.frozen = m.type === 2 ? 0.55 : 1.75;
        hit(s, m, Math.round(p.atk * 1.65));
      }
  }
  if (keys[0] && !p.cd[0] && (!target || distance(p, target) < 118)) {
    p.cd[0] = 0.44;
    p.face = Math.cos(dir) > 0 ? 1 : -1;
    effect(s, p, "slash", 0.26, { a: dir });
    for (const m of s.mobs)
      if (distance(p, m) < 125 && Math.cos(angle(p, m) - dir) > -0.32)
        hit(s, m, p.atk);
  }
}
function attack(s, m, living, dt) {
  m.walk = false;
  m.frozen -= dt;
  if (m.frozen > 0) return;
  const p = nearest(m, living),
    d = distance(m, p),
    a = angle(m, p);
  const mage = m.type === 1,
    boss = m.type === 2;
  const dmg = [9, 14, 30][m.type] + 4 * s.tier;
  m.cd -= dt;
  if (m.wind > 0) {
    m.wind -= dt;
    if (m.wind <= 0) {
      effect(s, m, "blast", 0.4);
      for (const h of living) if (distance(m, h) < 135) hurt(s, h, dmg);
      m.cd = 1.6;
    }
    return;
  }
  m.face = p.x > m.x ? 1 : -1;
  if (d > (mage ? 264 : boss ? 93 : 44)) {
    const step = (mage ? 52 : boss ? 74 : 64) * (s.tier === 1 ? 1.38 : 1) * dt;
    move(m, Math.cos(a) * step, Math.sin(a) * step);
    m.walk = true;
  } else if (m.cd <= 0) {
    if (mage) {
      s.shots.push({ x: m.x, y: m.y, a, dmg });
      m.cd = s.tier === 2 ? 1.05 : 2;
    } else if (boss) m.wind = 1.05;
    else {
      hurt(s, p, dmg);
      m.cd = 1.3;
    }
  }
  for (const other of s.mobs) {
    if (other === m) continue;
    const dist = distance(m, other);
    if (dist < 45) {
      const b = angle(other, m);
      move(
        m,
        Math.cos(b) * (45 - dist) * dt * 6,
        Math.sin(b) * (45 - dist) * dt * 6,
      );
    }
  }
}
export function tick(s, inputs, dt, reward) {
  if (s.end || !s.started) return;
  s.fx = s.fx.filter((f) => (f.left -= dt) > 0);
  for (const p of s.players) if (p.hp > 0) act(s, p, inputs[p.id] || {}, dt);
  s.mobs = s.mobs.filter((m) => {
    if (m.hp > 0) return true;
    effect(s, m, "loot", 1);
    reward(m.type === 2 ? "boss" : "kill");
    return false;
  });
  const living = s.players.filter((p) => p.hp > 0);
  if (!living.length) {
    s.end = "lost";
    return;
  }
  for (const m of s.mobs) attack(s, m, living, dt);
  s.shots = s.shots.filter((b) => {
    b.x += Math.cos(b.a) * dt * 168;
    b.y += Math.sin(b.a) * dt * 168;
    const p = nearest(b, living);
    if (distance(p, b) < 22) {
      hurt(s, p, b.dmg);
      return false;
    }
    return b.x > 0 && b.y > 0 && b.x < 1200 && b.y < 1200;
  });
  if (!s.mobs.length) {
    s.shots = [];
    if ((s.wait += dt) > 1.3) {
      if (s.wave === 3) {
        s.end = "won";
        reward("win");
      } else {
        s.wave++;
        s.wait = 0;
        spawn(s);
        for (const p of s.players) {
          p.hp = Math.min(p.max, p.hp + Math.ceil(p.max * 0.3));
          p.mp = 100;
        }
      }
    }
  }
}
