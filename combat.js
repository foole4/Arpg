export const maps = [
  ["Изумрудный тракт", "Лесные святилища", 0],
  ["Багровый склеп", "Лава и быстрые враги", -38],
  ["Ледяной бастион", "Мороз и шквал заклинаний", 165],
  ["Предел теней", "Двойные стражи", 260],
];
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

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
export function journey(tier, players, town = false) {
  const s = arena(tier, players);
  s.mobs = [];
  s.town = town;
  s.size = town ? 1200 : 2600;
  for (const p of players) {
    p.bound = town ? 940 : 2475;
    if (!town) {
      p.x += 700;
      p.y += 700;
    }
  }
  if (town) return s;
  const offset = Math.random() * Math.PI * 2;
  s.sites = Array.from({ length: 3 }, (_, i) => {
    const a = offset + (i * Math.PI * 2) / 3,
      r = 650 + Math.random() * 240;
    return {
      x: Math.round(1300 + r * Math.cos(a)),
      y: Math.round(1300 + r * Math.sin(a)),
      done: false,
    };
  });
  s.chests = Array.from({ length: 6 }, () => ({
    x: 300 + Math.random() * 2000,
    y: 300 + Math.random() * 2000,
  }));
  return s;
}
function explore(s, living, reward) {
  for (const box of s.chests)
    if (!box.done && living.some((p) => distance(p, box) < 72)) {
      box.done = true;
      effect(s, box, "loot", 1);
      reward("chest");
    }
  if (s.mobs.length) return;
  if (s.active != null) {
    s.sites[s.active].done = true;
    s.active = null;
    for (const p of living)
      p.hp = Math.min(p.max, p.hp + Math.ceil(p.max * 0.3));
    reward("seal");
    if (s.sites.every((site) => site.done)) {
      s.wave = 3;
      spawn(s);
      for (const m of s.mobs) {
        m.x += 700;
        m.y += 700;
        m.bound = 2475;
      }
      return;
    }
  }
  if (s.wave === 3) {
    s.end = "won";
    reward("win");
    return;
  }
  const i = s.sites.findIndex(
    (site) => !site.done && living.some((p) => distance(p, site) < 102),
  );
  if (i < 0) return;
  s.active = i;
  s.wave = s.sites.some((site) => site.done) ? 2 : 1;
  spawn(s);
  for (const m of s.mobs) {
    m.x += s.sites[i].x - 600;
    m.y += s.sites[i].y - 600;
    m.bound = 2475;
  }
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
  a.x = clamp(a.x + dx, a.bound === 940 ? 260 : 125, a.bound || 1075);
  a.y = clamp(a.y + dy, a.bound === 940 ? 260 : 125, a.bound || 1075);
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
  m.flash = 0.16;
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
  if (!x && !y && keys[0] && target && range > (p.role ? 230 : 74)) {
    x = Math.cos(dir);
    y = Math.sin(dir);
  }
  p.walk = !!(x || y);
  p.chill = Math.max(0, (p.chill || 0) - dt);
  const speed = p.chill ? 106 : 188;
  move(p, x * dt * speed, y * dt * speed);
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
    if (p.role === 2) {
      for (const ally of s.players)
        if (ally.hp > 0 && distance(p, ally) < 360) {
          ally.hp = Math.min(
            ally.max,
            ally.hp + Math.ceil((ally.max * 28) / 100),
          );
          effect(s, ally, "heal", 0.6);
        }
    } else if (p.role === 1) {
      const center = range < 340 ? target : p;
      effect(s, center, "blast", 0.52);
      for (const m of s.mobs)
        if (distance(center, m) < 145) hit(s, m, p.atk * 3);
    } else {
      p.immune = 1.2;
      effect(s, p, "ice", 0.52);
      for (const m of s.mobs)
        if (distance(p, m) < 215) {
          m.frozen = m.type === 2 ? 0.55 : 1.75;
          hit(s, m, Math.round(p.atk * 1.65));
        }
    }
  }
  if (p.role) {
    if (keys[0] && !p.cd[0] && range < 300) {
      p.cd[0] = 0.54;
      p.face = Math.cos(dir) > 0 ? 1 : -1;
      effect(s, p, "bolt", 0.25, { a: dir, r: range, green: p.role === 2 });
      hit(s, target, Math.round(p.atk * (p.role === 1 ? 1.45 : 1.05)));
    }
    return;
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
  m.flash = Math.max(0, (m.flash || 0) - dt);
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
  if (s.town) return;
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
    return (
      b.x > 0 && b.y > 0 && b.x < (s.size || 1200) && b.y < (s.size || 1200)
    );
  });
  if (s.sites) {
    if (s.mobs.length && (s.tier === 1 || s.tier === 2)) {
      s.timer = (s.timer ?? 2) - dt;
      if (s.timer <= 0) {
        s.timer = 4;
        const target = living[Math.floor(Math.random() * living.length)];
        s.trap = { x: target.x, y: target.y, left: 1.35 };
      }
      if (s.trap && (s.trap.left -= dt) <= 0) {
        const ice = s.tier === 2;
        for (const p of living)
          if (distance(p, s.trap) < 110 && p.immune <= 0) {
            hurt(s, p, ice ? 9 : 19);
            if (ice) p.chill = 2;
          }
        effect(s, s.trap, ice ? "ice" : "blast", 0.4);
        s.trap = null;
      }
    } else s.trap = null;
    return explore(s, living, reward);
  }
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
