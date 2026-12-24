import { distance, act, attack, nearest, hurt, effect } from "./battle.js";
export { clamp } from "./battle.js";
export const names = [
  "Янтарск",
  "Иней",
  "Медовый луг",
  "Северный кряж",
  "Чёрный брод",
  "Склеп",
  "Сердце горы",
];
export const roads = [[2], [3], [0, 3, 4, 5], [1, 2, 4, 6], [2, 3], [2], [3]];
export const items = [
  "Клинок",
  "Жезл огня",
  "Посох жизни",
  "Латы",
  "Сапоги",
  "Серебряный меч",
  "Одеяние",
  "Ботфорты",
  "Ясень",
  "Руда",
  "Кристалл",
];
export const slots = [0, 0, 0, 1, 2, 0, 1, 2];
export const recipes = [
  [1, 2, 0],
  [3, 1, 0],
  [4, 0, 1],
  [0, 4, 0],
  [2, 1, 0],
  [3, 6, 2],
  [5, 1, 1],
  [3, 3, 1],
];
export const skills = [
  "Мороз",
  "Метеор",
  "Исцеление",
  "Лечение 11 с",
  "Рывок",
  "Мороз +",
  "Лечение 7 с",
  "Дальний рывок",
];
const empty = () => items.map(() => 0);
export function create() {
  return { accounts: {}, areas: {}, orders: [], serial: 0, time: 0 };
}
export function login(w, key) {
  let p = w.accounts[key];
  if (!p) {
    p = w.accounts[key] = {
      id: ++w.serial,
      bag: empty(),
      banks: [empty(), empty()],
      gear: [0, 3, 4],
      xp: empty(),
      coins: 90,
      faction: 0,
      clan: "",
      party: 0,
      zone: 0,
    };
    p.bag[1] = 1;
    p.bag[2] = 1;
    p.name = "Странник " + p.id;
    enter(w, p, 0);
  }
  p.online = true;
  p.input = {};
  return p;
}
function power(p) {
  p.role = [0, 1, 2][p.gear[0]] || 0;
  const rank = (i) => Math.floor(Math.sqrt((p.xp[i] || 0) / 5));
  p.atk =
    p.gear[0] < 0 ? 6 : 19 + rank(p.gear[0]) * 3 + (p.gear[0] === 5 ? 14 : 0);
  p.max =
    100 +
    (p.gear[1] === 3 ? 55 : p.gear[1] === 6 ? 30 : 0) +
    p.gear.slice(1).reduce((n, i) => n + rank(i) * 7, 0);
  p.hp = Math.min(p.hp || p.max, p.max);
}
const layouts = [
  [
    [780, 930, 8],
    [1100, 1020, 9],
    [360, 670, 8],
    [1210, 430, 8],
    [600, 350, 9],
    [1480, 1200, 8],
  ],
  [
    [780, 920, 9],
    [1080, 1100, 9],
    [400, 400, 9],
    [1340, 590, 10],
    [720, 1300, 8],
  ],
  [
    [825, 1000, 10],
    [1190, 650, 10],
    [600, 700, 10],
    [400, 450, 9],
    [1430, 470, 10],
  ],
];
function mob(s, x, y, type) {
  const hp =
    [57, 62, s.zone === 6 ? 2100 : 420][type] * (s.zone === 4 ? 1.5 : 1);
  return {
    x,
    y,
    home: [x, y],
    type,
    hp,
    max: hp,
    face: -1,
    wind: 0,
    frozen: 0,
    cd: 1,
    bound: 1675,
  };
}
function area(zone) {
  const town = zone < 2;
  const s = {
    zone,
    town,
    size: town ? 1200 : 1800,
    tier: [0, 2, 0, 2, 1, 3, 1][zone],
    mobs: [],
    nodes: [],
    fx: [],
    shots: [],
    respawn: [],
  };
  if (!town) {
    s.nodes = (layouts[zone - 2] || []).map(([x, y, item]) => ({
      x,
      y,
      item,
      wait: 0,
    }));
    const spawns =
      zone >= 5
        ? [
            [900, 600, 0],
            [750, 500, 1],
            [1030, 480, 0],
            [900, 280, 2],
          ]
        : [
            [1050, 760, 0],
            [530, 540, 1],
            [820, 430, 0],
            [1250, 1330, 1],
            [520, 1080, 0],
            [1370, 580, 0],
          ];
    s.mobs = spawns.map((args) => mob(s, ...args));
  }
  return s;
}
function enter(w, p, z) {
  const group = p.party || p.id;
  const key = z < 5 ? String(z) : z + "-" + group;
  if (
    !w.areas[key] ||
    (z >= 5 &&
      !Object.values(w.accounts).some((a) => a.online && a.area === key))
  )
    w.areas[key] = area(z);
  Object.assign(p, {
    zone: z,
    area: key,
    x: z < 2 ? 600 : 900,
    y: z < 2 ? 600 : 900,
    walk: false,
    face: 1,
    bound: z < 2 ? 940 : 1675,
    immune: 2,
    cd: [0, 0, 0, 0],
    mp: 100,
    input: {},
    lock: 0,
  });
  power(p);
  if (z < 2) p.hp = p.max;
}
function add(p, i, n = 1) {
  p.bag[i] += n;
}
function note(p, msg) {
  p.message = msg;
  p.seq = (p.seq || 0) + 1;
}
function auction(w, p, id) {
  const order = w.orders.find((o) => o.id === id && o.zone === p.zone);
  if (!order) return;
  if (order.owner !== p.id) {
    if (p.coins < order.price) return note(p, "Недостаточно монет");
    p.coins -= order.price;
    const seller = Object.values(w.accounts).find((a) => a.id === order.owner);
    seller.coins += order.price;
    note(seller, "Лот продан · +" + order.price);
  }
  add(p, order.item);
  w.orders.splice(w.orders.indexOf(order), 1);
}
export function command(w, p, cmd) {
  if (!cmd || !p.online) return;
  const { op, i, value } = cmd,
    s = w.areas[p.area];
  if (op === "input") {
    if (
      !Number.isFinite(cmd.x) ||
      !Number.isFinite(cmd.y) ||
      !Array.isArray(cmd.keys)
    )
      return;
    const d = Math.max(1, Math.hypot(cmd.x, cmd.y));
    p.input = {
      x: cmd.x / d,
      y: cmd.y / d,
      keys: cmd.keys.slice(0, 4).map(Boolean),
    };
    p.seen = w.time;
    return;
  }
  if (op === "travel" && roads[p.zone].includes(i)) {
    if (p.lock > w.time) return note(p, "Вы в бою · отойдите от врагов");
    enter(w, p, i);
    return;
  }
  if (op === "gather") {
    const n = nearest(
      p,
      s.nodes.filter((n) => !n.wait),
    );
    if (!n || distance(p, n) > 105) return note(p, "Подойдите к ресурсу");
    n.wait = 19;
    add(p, n.item, 2);
    note(p, items[n.item] + " +2");
    effect(s, n, "loot", 1);
    return;
  }
  if (op === "join" && p.zone !== 4) {
    const leader = Object.values(w.accounts).find(
      (a) => a.online && a.id === i,
    );
    p.party = leader ? leader.party || leader.id : 0;
    if (leader) leader.party = p.party;
    return;
  }
  if (p.zone > 1) return;
  if (
    op === "clan" &&
    typeof value === "string" &&
    /^[а-яёa-z0-9 -]{0,16}$/iu.test(value)
  ) {
    p.clan = value.trim().toUpperCase();
    return;
  }
  if (op === "faction") {
    p.faction = p.zone;
    return;
  }
  if (op === "buy") {
    auction(w, p, i);
    return;
  }
  if (!Number.isInteger(i) || !items[i]) return;
  const bank = p.banks[p.zone],
    slot = slots[i];
  if (op === "equip" && slot != null && p.bag[i]) {
    const old = p.gear[slot];
    if (old >= 0) add(p, old);
    p.gear[slot] = i;
    add(p, i, -1);
    power(p);
    p.hp = p.max;
  }
  if (op === "remove" && slot != null && p.gear[slot] === i) {
    add(p, i);
    p.gear[slot] = -1;
    power(p);
  }
  if (op === "store" && p.bag[i]) {
    bank[i]++;
    add(p, i, -1);
  }
  if (op === "take" && bank[i]) {
    bank[i]--;
    add(p, i);
  }
  if (
    op === "sell" &&
    p.bag[i] &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9999 &&
    w.orders.filter((o) => o.owner === p.id).length < 20
  ) {
    add(p, i, -1);
    w.orders.push({
      owner: p.id,
      item: i,
      price: value,
      zone: p.zone,
      id: ++w.serial,
    });
  }
  if (op === "craft" && recipes[i]) {
    if (!recipes[i].every((n, j) => p.bag[j + 8] >= n))
      return note(p, "Не хватает ресурсов");
    recipes[i].forEach((n, j) => add(p, j + 8, -n));
    add(p, i);
    note(p, "Создано · " + items[i]);
  }
}
export function allied(a, b) {
  return (
    a === b ||
    !!((a.party && a.party === b.party) || (a.clan && a.clan === b.clan)) ||
    a.faction === b.faction
  );
}
function death(w, p, killer) {
  if (killer && p.zone === 4) {
    for (const i of p.gear) if (i >= 0) add(killer, i);
    p.bag.forEach((n, i) => add(killer, i, n));
    killer.coins += p.coins;
    p.bag = empty();
    p.gear = [-1, -1, -1];
    p.coins = 0;
    note(killer, "Трофеи · " + p.name);
    note(p, "Поражение в PvP · имущество передано победителю");
  } else note(p, "Поражение · вещи сохранены");
  enter(w, p, p.faction);
}
function update(w, s, players, dt) {
  s.fx = s.fx.filter((f) => (f.left -= dt) > 0);
  for (const n of s.nodes) n.wait = Math.max(0, n.wait - dt);
  for (const p of players) {
    if (p.area !== s.key || p.hp <= 0) continue;
    const foes =
      s.zone === 4
        ? players.filter((a) => a.area === p.area && !allied(p, a) && a.hp > 0)
        : [];
    const input = w.time - p.seen < 0.45 ? p.input : {};
    act(
      {
        ...s,
        players: players.filter((a) => allied(a, p)),
        mobs: [...s.mobs, ...foes],
      },
      p,
      input,
      dt,
    );
    for (const a of foes) {
      if (distance(a, p) < 370) p.lock = a.lock = w.time + 5;
      if (a.hp <= 0) death(w, a, p);
    }
    if (p.lock <= w.time) p.hp = Math.min(p.max, p.hp + dt * 4);
  }
  const living = players.filter((p) => p.area === s.key && p.hp > 0);
  if (!living.length) return;
  s.respawn = s.respawn.filter((m) => {
    if ((m.delay -= dt) > 0) return true;
    s.mobs.push(mob(s, ...m.home, m.type));
    return false;
  });
  s.mobs = s.mobs.filter((m) => {
    if (m.hp > 0) return true;
    effect(s, m, "loot", 1);
    for (const p of living)
      if (distance(m, p) < 520) {
        const boss = m.type === 2;
        p.coins += (boss ? 80 : 8) + (p.faction === s.zone - 2 ? 4 : 0);
        for (const i of p.gear) if (i >= 0) p.xp[i] += boss ? 10 : 1;
        add(p, boss ? 10 : s.zone === 2 ? 8 : 9, boss ? 4 : 1);
        if (boss) add(p, s.zone === 6 ? 5 : 6);
        note(
          p,
          boss ? "Босс повержен · добыча в сумке" : "Добыча · +1 мастерство",
        );
        power(p);
      }
    if (s.zone < 5) s.respawn.push({ home: m.home, type: m.type, delay: 24 });
    return false;
  });
  for (const m of s.mobs) {
    const targets = living.filter(
      (p) => distance(p, m) < (m.type === 2 ? 520 : 335),
    );
    if (targets.length) {
      targets.forEach((p) => (p.lock = w.time + 4));
      attack(s, m, targets, dt);
    } else m.walk = false;
  }
  s.shots = s.shots.filter((b) => {
    b.x += Math.cos(b.a) * dt * 168;
    b.y += Math.sin(b.a) * dt * 168;
    const p = nearest(b, living);
    if (distance(p, b) < 22) {
      hurt(s, p, b.dmg);
      return false;
    }
    return b.x > 0 && b.y > 0 && b.x < 1800 && b.y < 1800;
  });
  for (const p of living) if (p.hp <= 0) death(w, p);
}
export function step(w, dt) {
  w.time += dt;
  const groups = new Map();
  for (const p of Object.values(w.accounts))
    if (p.online) {
      if (!groups.has(p.area)) groups.set(p.area, []);
      groups.get(p.area).push(p);
    }
  for (const [key, players] of groups) {
    const s = w.areas[key];
    s.key = key;
    update(w, s, players, dt);
  }
}
export function view(w, p) {
  const people = Object.values(w.accounts).filter((a) => a.online);
  const roster = people.map(({ id, name, zone, clan, faction, party }) => ({
    id,
    name,
    zone,
    clan,
    faction,
    party,
  }));
  const players = people
    .filter((a) => a.area === p.area)
    .map(({ id, x, y, face, hp, max, role, walk, immune, cd, name }) => ({
      id,
      x,
      y,
      face,
      hp,
      max,
      role,
      walk,
      immune,
      cd,
      name,
    }));
  return {
    ...w.areas[p.area],
    players,
    roster,
    me: p,
    orders: w.orders.filter((o) => o.zone === p.zone),
  };
}
