export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export function nearest(from, list) {
  return list.reduce(
    (best, a) => (!best || distance(from, a) < distance(from, best) ? a : best),
    null,
  );
}
export function move(a, dx, dy) {
  a.x = clamp(a.x + dx, a.bound === 940 ? 260 : 125, a.bound || 1075);
  a.y = clamp(a.y + dy, a.bound === 940 ? 260 : 125, a.bound || 1075);
  if (Math.abs(dx) > 0.01) a.face = Math.sign(dx);
}
export function effect(s, p, type, time = 0.36, extra = {}) {
  s.fx.push({ x: p.x, y: p.y, type, left: time, time, ...extra });
}
export function hurt(s, p, dmg) {
  if (p.immune > 0) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.immune = 0.32;
  effect(s, p, "text", 0.6, { label: "−" + dmg, color: "#ff7968" });
}
export function hit(s, m, damage) {
  if (m.gear && m.immune > 0) return;
  m.hp -= damage;
  m.flash = 0.16;
  effect(s, m, "text", 0.54, { label: damage, color: "#ffeab5" });
}
export function act(s, p, input, dt) {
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
  if (p.gear[2] >= 0 && keys[2] && !p.cd[2]) {
    const a = p.walk ? Math.atan2(y, x) : dir;
    effect(s, p, "dash", 0.33, { a });
    move(
      p,
      Math.cos(a) * (p.gear[2] === 7 ? 240 : 146),
      Math.sin(a) * (p.gear[2] === 7 ? 240 : 146),
    );
    p.immune = 0.46;
    p.cd[2] = 2.4;
  }
  if (p.gear[1] >= 0 && keys[3] && !p.cd[3] && p.hp < p.max) {
    p.hp = Math.min(p.max, p.hp + Math.ceil(p.max * 0.48));
    p.cd[3] = p.gear[1] === 6 ? 7 : 11;
    effect(s, p, "heal", 0.55);
  }
  if (p.gear[0] >= 0 && keys[1] && !p.cd[1] && p.mp >= 32) {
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
export function attack(s, m, living, dt) {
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
