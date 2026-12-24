import { journey, player, tick, maps, clamp } from "./combat.js";
import { render } from "./render.js";
const $ = (id) => document.getElementById(id);
const panel = $("panel");
let profile = {
  level: 1,
  xp: 0,
  coins: 0,
  points: 0,
  talents: [0, 0],
  unlocked: 0,
  gear: [null, null, null],
  bag: [],
};
const key = "ash-frontier-1";
try {
  profile = JSON.parse(localStorage.getItem(key)) || profile;
} catch {}
const roles = ["Страж", "Пиромант", "Целительница"];
profile.role ??= 0;
profile.quest ??= -1;
const slots = ["Клинок", "Кираса", "Печать"];
const colors = ["#e2dfd5", "#74bdff", "#ffd173", "#ff9249"];
const qualities = ["Простой", "Магический", "Редкий", "Древний"];
const names = ["углей", "рассвета", "бездны", "грозы", "охотника"];
const random = (n) => Math.floor(Math.random() * n);
function stats() {
  const [weapon, armor, ring] = profile.gear;
  return {
    role: profile.role,
    max:
      125 + profile.level * 10 + profile.talents[1] * 20 + (armor?.value || 0),
    atk:
      16 +
      profile.level * 2 +
      profile.talents[0] * 4 +
      (weapon?.value || 0) +
      (ring?.value || 0),
  };
}
function required() {
  return profile.level * 55;
}
let noticeTimer;
function notify(msg) {
  $("notice").textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 2400);
}
let id = 0,
  world = journey(0, [player(0, stats())], true);
const me = () => world.players.find((p) => p.id === id) || world.players[0];
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile));
  } catch {
    notify("Браузер не разрешил сохранение");
  }
  if (id) send(host, { stats: stats() });
  else updateStats(me(), stats());
}
function updateStats(p, data) {
  if (!p || !Number.isFinite(data?.max) || !Number.isFinite(data?.atk)) return;
  if (roles[data.role]) p.role = data.role;
  p.max = clamp(data.max, 1, 100000);
  p.atk = clamp(data.atk, 1, 10000);
  p.hp = Math.min(p.hp, p.max);
}
function reward(kind, tier) {
  if (kind === "seal" || kind === "chest") {
    const gold = (kind === "seal" ? 15 : 25) * (tier + 1);
    profile.coins += gold;
    if (kind === "seal" && profile.quest >= 0)
      profile.quest = Math.min(3, profile.quest + 1);
    notify(
      (kind === "seal" ? "Печать снята" : "Тайник") + "  ·  +" + gold + " ◈",
    );
    save();
    return;
  }
  const win = kind === "win",
    boss = kind === "boss";
  profile.coins += (win ? 40 : boss ? 20 : 3 + random(5)) * (tier + 1);
  profile.xp += (win ? 30 : boss ? 40 : 10) * (tier + 1);
  if (win) profile.unlocked = Math.max(profile.unlocked, Math.min(3, tier + 1));
  else if (boss || Math.random() < 0.28) {
    const slot = random(3),
      rarity = boss ? 2 + random(2) : Math.floor(Math.random() ** 2 * 3);
    const value = (tier + 1 + random(3) + rarity * 3) * (slot === 1 ? 5 : 1);
    const item = { slot, rarity, value, name: random(names.length) };
    if (profile.bag.length < 30) {
      profile.bag.unshift(item);
      notify("✦  " + slots[slot] + " " + names[item.name] + "  +" + value);
    } else {
      profile.coins += price(item);
      notify("Рюкзак полон · находка продана");
    }
  }
  while (profile.xp >= required()) {
    profile.xp -= required();
    profile.level++;
    profile.points++;
    notify("Уровень " + profile.level + "  ·  +1 очко таланта");
  }
  save();
}
function distribute(kind) {
  for (const conn of guests.values())
    send(conn, { reward: kind, tier: world.tier });
  reward(kind, world.tier);
}
const control = { x: 0, y: 0, keys: [false, false, false, false] },
  pressed = new Set();
const inputs = {},
  pending = new Set();
function reset() {
  control.x = control.y = 0;
  pressed.clear();
  pending.clear();
  control.keys.fill(false);
  $("stick").firstElementChild.style.transform = "";
  document
    .querySelectorAll(".active")
    .forEach((b) => b.classList.remove("active"));
}
function readInput() {
  let x = control.x + Number(pressed.has("KeyD")) - Number(pressed.has("KeyA"));
  let y = control.y + Number(pressed.has("KeyS")) - Number(pressed.has("KeyW"));
  const d = Math.max(1, Math.hypot(x, y));
  const keys = control.keys.map(
    (v, i) =>
      v ||
      pending.has(i) ||
      pressed.has(["Space", "KeyQ", "ShiftLeft", "KeyE"][i]),
  );
  pending.clear();
  return { x: x / d, y: y / d, keys };
}
function action(i, down) {
  control.keys[i] = down;
  if (down) pending.add(i);
  $("actions").children[i].classList.toggle("active", down);
}
["Удар", "Ледяное кольцо", "Рывок", "Зелье"].forEach((name, i) => {
  const b = document.createElement("button");
  b.className = "a" + i;
  b.setAttribute("aria-label", name);
  b.innerHTML = "<span></span>";
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    action(i, true);
  };
  b.onlostpointercapture = () => action(i, false);
  $("actions").append(b);
});
const pad = $("joystick"),
  stick = $("stick");
let finger = null,
  origin;
pad.onpointerdown = (e) => {
  if (finger !== null) return;
  finger = e.pointerId;
  pad.setPointerCapture(finger);
  const rect = stick.getBoundingClientRect();
  origin = {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
    r: rect.width * 0.31,
  };
  if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > origin.r * 1.7) {
    origin.x = e.clientX;
    origin.y = e.clientY;
  }
  pad.onpointermove(e);
};
pad.onpointermove = (e) => {
  if (e.pointerId !== finger) return;
  const x = e.clientX - origin.x,
    y = e.clientY - origin.y,
    d = Math.max(origin.r, Math.hypot(x, y));
  control.x = x / d;
  control.y = y / d;
  stick.firstElementChild.style.transform =
    "translate(" + (x / d) * origin.r + "px," + (y / d) * origin.r + "px)";
};
pad.onlostpointercapture = () => {
  finger = null;
  control.x = control.y = 0;
  stick.firstElementChild.style.transform = "";
};
window.onblur = reset;
window.onkeydown = (e) => {
  if (panel.open) return;
  if (e.code === "KeyI") inventory();
  else if (e.code === "KeyM") atlas();
  else pressed.add(e.code);
  if (e.code === "Space") e.preventDefault();
};
window.onkeyup = (e) => pressed.delete(e.code);
window.oncontextmenu = (e) => e.preventDefault();
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen)
      await document.documentElement.requestFullscreen();
    else if (document.documentElement.webkitRequestFullscreen)
      document.webkitFullscreenElement
        ? document.webkitExitFullscreen()
        : document.documentElement.webkitRequestFullscreen();
    else throw Error();
  } catch {
    show(
      "Полный экран",
      "<p>Браузер не разрешил полноэкранный режим. На iPhone откройте игру в Safari, выберите «Поделиться» → «На экран Домой» и запустите её с иконки.</p>",
    );
  }
};
document.onfullscreenchange = () =>
  document
    .querySelector("#fullscreen use")
    .setAttribute("href", document.fullscreenElement ? "#exit" : "#full");
function show(title, html, close = true) {
  reset();
  panel.innerHTML =
    (close
      ? '<button class="close" aria-label="Закрыть" data-do="close">×</button>'
      : "") +
    "<h2>" +
    title +
    "</h2>" +
    html;
  if (!panel.open) {
    panel.showModal();
    panel.scrollTop = 0;
  }
}
function button(text, fn, value = "", css = "", disabled = false) {
  return (
    '<button data-do="' +
    fn +
    '" data-value="' +
    value +
    '" class="' +
    css +
    '" ' +
    (disabled ? "disabled" : "") +
    ">" +
    text +
    "</button>"
  );
}
function row(title, desc, buttons) {
  return (
    '<div class="row"><div>' +
    title +
    "<small>" +
    desc +
    "</small></div>" +
    buttons +
    "</div>"
  );
}
function price(item) {
  return 6 + item.rarity * 9 + item.value;
}
function itemRow(item, i, worn) {
  const title =
    '<span style="color:' +
    colors[item.rarity] +
    '">' +
    slots[item.slot] +
    " " +
    names[item.name] +
    "</span>";
  const desc =
    qualities[item.rarity] +
    " · +" +
    item.value +
    (item.slot === 1 ? " здоровья" : " урона");
  return row(
    title,
    desc,
    worn
      ? button("Снять", "remove", i, "", profile.bag.length >= 30)
      : button("Надеть", "equip", i) + button(price(item) + " ◈", "sell", i),
  );
}
function inventory() {
  show(
    "Снаряжение",
    "<p>Золото  " +
      profile.coins +
      " ◈  ·  Урон " +
      stats().atk +
      "  ·  Здоровье " +
      stats().max +
      "</p>" +
      profile.gear
        .map((item, i) =>
          item ? itemRow(item, i, true) : row(slots[i], "Пусто", ""),
        )
        .join("") +
      button(
        "Купить тайник  ·  45 ◈",
        "buy",
        "",
        "primary",
        profile.coins < 45 || profile.bag.length >= 30,
      ) +
      "<h3>Рюкзак  " +
      profile.bag.length +
      "/30</h3><small>Кнопка с ценой продаёт предмет. При полном рюкзаке новая добыча продаётся автоматически.</small>" +
      profile.bag.map((item, i) => itemRow(item, i, false)).join(""),
  );
}
function hero() {
  show(
    roles[profile.role] + "  ·  " + profile.level + " ур.",
    (world.town ? button("Выбрать класс", "classes", "", "primary") : "") +
      "<p>Опыт " +
      profile.xp +
      " / " +
      required() +
      "  ·  Очки талантов " +
      profile.points +
      "</p>" +
      ["Сила", "Стойкость"]
        .map((name, i) =>
          row(
            name + "  ·  " + profile.talents[i],
            i ? "+20 к здоровью" : "+4 к урону",
            button("+", "talent", i, "", !profile.points),
          ),
        )
        .join("") +
      "<h3>Управление</h3><p>Двигайтесь левым стиком или WASD. Удерживайте меч (пробел), чтобы подойти к цели и бить по дуге. Движение стиком отменяет автоматическое сближение.</p><p>Навык (Q) расходует 32 маны. Страж замораживает врагов, Пиромант бьёт огнём по области, Целительница лечит группу. Рывок (Shift) позволяет уклониться. Зелье (E) лечит 48% здоровья.</p><p>Добыча собирается автоматически. Снимите три печати и победите босса, чтобы открыть следующую карту. В группе меню не останавливает бой.</p>",
  );
}
function atlas() {
  show(
    "Врата миров",
    (!id && !world.town
      ? button("Вернуться в город", "town", "", "primary")
      : "") +
      "<p>" +
      (id
        ? "Карту выбирает ведущий."
        : "Подойдите к золотым меткам и победите защитников. Оранжевые точки — тайники. Добыча сохраняется.") +
      "</p>" +
      maps
        .map(([name, mod], i) =>
          row(
            '<i class="tile" style="background-image:url(assets/land' +
              i +
              '.webp)"></i>' +
              (i + 1) +
              " · " +
              name,
            mod + " · ×" + (i + 1) + " опыта",
            button(
              i > profile.unlocked ? "Закрыто" : "Войти",
              "start",
              i,
              "",
              id || i > profile.unlocked,
            ),
          ),
        )
        .join(""),
  );
}
function result() {
  const win = world.end === "won";
  show(
    win ? "Карта пройдена" : "Страж пал",
    "<p>" +
      maps[world.tier][0] +
      " · " +
      (win
        ? "Босс повержен. Награда за карту — " + 40 * (world.tier + 1) + " ◈."
        : "Добыча и опыт сохранены.") +
      "</p>" +
      (id
        ? "<p>Ждём выбора ведущего…</p>"
        : button("Снова в бой", "start", world.tier, "primary") +
          button("В город", "town")) +
      button("Снаряжение", "inventory"),
    false,
  );
}
function start(tier, town = false) {
  if (id || tier > profile.unlocked) return;
  world = journey(
    tier,
    world.players.map((p) =>
      player(p.id, { role: p.role, max: p.max, atk: p.atk }),
    ),
    town,
  );
  panel.close();
}
function classes() {
  show(
    "Зал гильдии",
    roles
      .map((name, i) =>
        row(
          '<img class="tile" src="assets/' +
            ["hero", "role0", "role1"][i] +
            '.webp">' +
            name,
          [
            "Защита · Ледяной купол даёт 1,2 с неуязвимости и замораживает врагов",
            "Урон · Дальние атаки и взрыв с тройным уроном",
            "Поддержка · Дальний бой и лечение союзников рядом на 28%",
          ][i],
          button(
            i === profile.role ? "Выбран" : "Выбрать",
            "role",
            i,
            "",
            profile.role === i,
          ),
        ),
      )
      .join("") +
      "<p>Уровень, таланты и экипировка общие для всех классов.</p>",
  );
}
function quest() {
  const q = profile.quest;
  show(
    "Летописец Элиан",
    '<img class="tile" src="assets/role3.webp"><h3>Три печати</h3><p>За вратами гаснут маяки. Очистите три святилища на любом этаже и вернитесь ко мне.</p><progress max="3" value="' +
      Math.max(0, q) +
      '"></progress><p>Награда · 100 ◈ и очко таланта</p>' +
      button(
        q < 0
          ? "Взять задание"
          : q === 3
            ? "Забрать награду"
            : q + " / 3 печатей",
        "contract",
        "",
        "primary",
        q >= 0 && q < 3,
      ),
  );
}
function forge() {
  show(
    "Кузнец Бран",
    '<img class="tile" src="assets/role2.webp"><p>Усилю надетый предмет до пяти раз. В кошельке ' +
      profile.coins +
      " ◈</p>" +
      profile.gear
        .map((item, i) => {
          if (!item) return row(slots[i], "Наденьте предмет", "");
          const n = item.rank || 0,
            cost = 50 * (1 + n);
          return row(
            slots[i] + " +" + item.value,
            "Закалка " + n + "/5 · +" + (i === 1 ? 10 : 2),
            button(
              cost + " ◈",
              "upgrade",
              i,
              "",
              n >= 5 || profile.coins < cost,
            ),
          );
        })
        .join("") +
      button("Снаряжение", "inventory", "", "primary"),
  );
}
$("forge").onclick = forge;
$("quest").onclick = quest;
$("portal").onclick = atlas;
$("change").onclick = classes;
const commands = {
  town: () => start(0, true),
  classes,
  role: (i) => {
    if (world.town) {
      profile.role = i;
      save();
      panel.close();
    }
  },
  contract: () => {
    if (profile.quest === 3) {
      profile.coins += 100;
      profile.points++;
      profile.quest = -1;
    } else if (profile.quest < 0) profile.quest = 0;
    save();
    panel.close();
  },
  upgrade: (i) => {
    const item = profile.gear[i],
      n = item.rank || 0,
      cost = 50 * (1 + n);
    if (world.town && n < 5 && profile.coins >= cost) {
      profile.coins -= cost;
      item.rank = n + 1;
      item.value += i === 1 ? 10 : 2;
      save();
      forge();
    }
  },

  close: () => panel.close(),
  start,
  atlas,
  inventory,
  remove: (i) => {
    profile.bag.unshift(profile.gear[i]);
    profile.gear[i] = null;
    save();
    inventory();
  },
  equip: (i) => {
    const item = profile.bag.splice(i, 1)[0],
      old = profile.gear[item.slot];
    if (old) profile.bag.unshift(old);
    profile.gear[item.slot] = item;
    save();
    inventory();
  },
  sell: (i) => {
    profile.coins += price(profile.bag.splice(i, 1)[0]);
    save();
    inventory();
  },
  buy: () => {
    profile.coins -= 45;
    profile.bag.unshift({
      slot: random(3),
      rarity: 1 + random(3),
      value: 4 + random(7) + profile.unlocked * 2,
      name: random(names.length),
    });
    save();
    inventory();
  },
  talent: (i) => {
    if (profile.points) {
      profile.talents[i]++;
      profile.points--;
      save();
      hero();
    }
  },
  create: () => connect(),
  join: () => connect($("code").value.trim().toLowerCase()),
  leave: () => disconnect("Группа закрыта"),
  copy: async () => {
    const link = $("link");
    link.select();
    try {
      await navigator.clipboard.writeText(link.value);
      $("copy").textContent = "Скопировано";
    } catch {
      $("copy").textContent = "Скопируйте выделенную ссылку";
    }
  },
};
panel.onclick = (e) => {
  const b = e.target.closest("button");
  if (b) commands[b.dataset.do](Number(b.dataset.value));
};
$("hero").onclick = hero;
$("inventory").onclick = inventory;
$("atlas").onclick = atlas;
$("group").onclick = group;

// PeerJS handles discovery. Only the host advances the shared arena.
let peer,
  host,
  room = "",
  online = false,
  timeout,
  lastPacket = 0;
const guests = new Map();
const invite = new URL(location.href).searchParams.get("room") || "";
function group() {
  const text =
    "<p>До 4 игроков. Ведущий выбирает карты и должен оставаться в игре. Прямое соединение WebRTC раскрывает участникам сетевые адреса. Играйте с друзьями.</p>";
  if (!peer)
    show(
      "Группа",
      text +
        button("Создать комнату", "create", "", "primary") +
        '<input id="code" maxlength="12" placeholder="Код комнаты" autocapitalize="off" value="' +
        (/^[a-f0-9]{12}$/.test(invite) ? invite : "") +
        '">' +
        button("Присоединиться", "join", "", "primary"),
    );
  else
    show(
      online ? "Группа · " + world.players.length + "/4" : "Соединение…",
      text +
        (online
          ? "<h3>Код " +
            room +
            '</h3><input readonly id="link" value="' +
            location.origin +
            location.pathname +
            "?room=" +
            room +
            '"><button id="copy" class="primary" data-do="copy">Копировать ссылку</button>'
          : "") +
        button("Выйти из группы", "leave"),
    );
}
function send(conn, msg) {
  if (conn?.open && conn.bufferSize < 6) conn.send(msg);
}
function disconnect(msg) {
  const old = peer;
  clearTimeout(timeout);
  peer = host = null;
  online = false;
  room = "";
  guests.clear();
  old?.destroy();
  if (id) {
    id = 0;
    start(0, true);
  } else world.players = [me()];
  panel.close();
  notify(msg);
}
function connect(code) {
  if (peer) return;
  if (code !== undefined && !/^[a-f0-9]{12}$/.test(code)) {
    $("code").setCustomValidity("Введите 12 символов кода");
    $("code").reportValidity();
    return;
  }
  room =
    code ||
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
  const local =
    location.hostname === "127.0.0.1" && location.search.includes("testPeer");
  const options = local ? { host: "127.0.0.1", port: 9000, path: "/" } : {};
  const instance = (peer = new Peer(
    code ? undefined : "ash-v2-" + room,
    options,
  ));
  group();
  const fail = () => {
    if (peer === instance)
      disconnect("Нет связи · проверьте сеть и код комнаты");
  };
  timeout = setTimeout(fail, 18000);
  instance.on("error", (e) => {
    if (!online || id) fail();
    else notify("Ошибка связи с игроком");
  });
  instance.on("open", () => {
    if (peer !== instance) return;
    if (!code) {
      clearTimeout(timeout);
      online = true;
      group();
      return;
    }
    host = instance.connect("ash-v2-" + room, {
      reliable: true,
      serialization: "json",
    });
    host.on("open", () => send(host, { stats: stats() }));
    host.on("close", fail);
    host.on("data", (msg) => {
      if (peer !== instance) return;
      lastPacket = performance.now();
      if (msg.full) {
        disconnect("Комната заполнена");
        return;
      }
      if (msg.world) {
        if (!online) {
          clearTimeout(timeout);
          online = true;
          id = msg.id;
          panel.close();
          notify("Вы в группе");
        }
        if (world.town !== msg.world.town || (world.end && !msg.world.end))
          panel.close();
        world = msg.world;
      } else if (
        ["kill", "boss", "win", "seal", "chest"].includes(msg.reward) &&
        maps[msg.tier]
      )
        reward(msg.reward, msg.tier);
    });
  });
  instance.on("connection", (conn) => {
    if (code) {
      conn.close();
      return;
    }
    let slot;
    conn.on("open", () => {
      if (instance !== peer) return;
      slot = [1, 2, 3].find((i) => !guests.has(i));
      if (!slot) {
        send(conn, { full: true });
        setTimeout(() => conn.close(), 500);
        return;
      }
      guests.set(slot, conn);
      world.players.push(
        player(slot, {
          atk: 18,
          max: 135,
          x: me().x + 25,
          y: me().y,
          bound: me().bound,
        }),
      );
      inputs[slot] = {};
      notify("Игрок присоединился");
      if (panel.open && $("link")) group();
    });
    conn.on("data", (msg) => {
      if (instance !== peer || guests.get(slot) !== conn || !msg) return;
      if (msg.stats)
        updateStats(
          world.players.find((p) => p.id === slot),
          msg.stats,
        );
      if (msg.input) {
        const { x, y, keys } = msg.input;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Array.isArray(keys))
          return;
        const d = Math.max(1, Math.hypot(x, y));
        inputs[slot] = {
          x: x / d,
          y: y / d,
          keys: keys.slice(0, 4).map(Boolean),
          time: performance.now(),
        };
      }
    });
    conn.on("close", () => {
      if (instance !== peer || guests.get(slot) !== conn) return;
      guests.delete(slot);
      delete inputs[slot];
      world.players = world.players.filter((p) => p.id !== slot);
      notify("Игрок вышел");
    });
  });
}
function hud(p) {
  const text = (key, value) => {
    const el = $(key);
    if (el.textContent !== String(value)) el.textContent = value;
  };
  document.body.classList.toggle("town", !!world.town);
  document.body.dataset.role = profile.role;
  text("role", roles[profile.role]);
  text("zone", world.town ? "Златоград" : maps[world.tier][0]);
  text(
    "goal",
    world.town
      ? profile.quest < 0
        ? "Город гильдий"
        : profile.quest === 3
          ? "Награда у Элиана"
          : "Печати · " + profile.quest + " / 3"
      : p.hp <= 0
        ? "Наблюдение"
        : world.wave === 3
          ? "Владыка пепла"
          : world.mobs.length
            ? "Защитники · " + world.mobs.length
            : "Найдите печати · " +
              world.sites.filter((a) => a.done).length +
              " / 3",
  );
  text("coins", profile.coins);
  text("level", profile.level);
  text("hp", p.hp + " / " + p.max);
  text("mp", Math.floor(p.mp) + " / 100");
  $("life").style.width = (p.hp / p.max) * 100 + "%";
  $("energy").style.width = p.mp + "%";
  $("xp").style.width = (profile.xp / required()) * 100 + "%";
  $("hero").classList.toggle("alert", profile.points > 0);
  $("group").classList.toggle("alert", online);
  p.cd.forEach((v, i) => {
    const el = $("actions").children[i].firstChild;
    const label =
      i === 0 ? "" : v > 0 ? Math.ceil(v) : i === 1 && p.mp < 32 ? "32" : "";
    if (el.textContent !== String(label)) el.textContent = label;
  });
}
let prev = performance.now(),
  lastNet = 0,
  lastHUD = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const net = now - lastNet >= 50;
  if (net) lastNet = now;
  if (id) {
    if (net) send(host, { input: readInput() });
    if (now - lastPacket > 15000) disconnect("Ведущий недоступен");
  } else if (!panel.open || guests.size) {
    inputs[0] = readInput();
    for (const n of guests.keys())
      if (now - inputs[n].time > 400) inputs[n] = {};
    if (!world.started)
      world.started = world.players.some((p) => {
        const v = inputs[p.id];
        return !!(v?.x || v?.y || v?.keys?.some(Boolean));
      });
    tick(world, inputs, dt, distribute);
    if (net) for (const [n, conn] of guests) send(conn, { id: n, world });
  }
  if (world.end && !panel.open) result();
  if (now - lastHUD > 70) {
    hud(me());
    lastHUD = now;
  }
  render(world, me(), now / 1000);
  requestAnimationFrame(frame);
}
if (invite) group();
requestAnimationFrame(frame);
