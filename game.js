import { session, room, serverURL } from "./net.js";
import { names, roads, slots, items, skills, recipes } from "./combat.js";
import { render } from "./render.js";
const $ = (id) => document.getElementById(id),
  panel = $("panel");
let timer, screen;
function notify(msg) {
  $("notice").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("notice").textContent = ""), 2900);
}
const net = session(() => {
  panel.close();
  notify(net.status);
});
const me = () => net.world.me;
const control = { x: 0, y: 0, keys: [false, false, false, false] },
  pressed = new Set();
const pending = new Set();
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
const icons = ["⚔", "☄", "✤", "⛨", "➤", "⚔", "✦", "➤", "♠", "⬟", "♦"];
const item = (i) => '<b class="glyph">' + icons[i] + "</b>" + items[i];
const desc = (i) =>
  skills[i]
    ? skills[i] +
      " · мастерство " +
      Math.floor(Math.sqrt(me().xp[i] / 5)) +
      " (" +
      me().xp[i] +
      ")"
    : "Материал";
function bag(action, label) {
  return (
    me()
      .bag.map((count, i) =>
        count
          ? row(
              item(i) + " ×" + count,
              desc(i),
              action === "equip" && slots[i] == null
                ? ""
                : button(label, action, i, "", !net.world.town),
            )
          : "",
      )
      .join("") || "<p>Сумка пуста</p>"
  );
}
function inventory() {
  screen = inventory;
  const p = me();
  show(
    "Снаряжение",
    "<p>Урон " +
      p.atk +
      " · Здоровье " +
      p.max +
      " · " +
      p.coins +
      " ◈</p>" +
      p.gear
        .map((i, k) =>
          i < 0
            ? row(["Оружие", "Доспех", "Обувь"][k], "Пусто", "")
            : row(
                item(i),
                desc(i),
                button("Снять", "remove", i, "", !net.world.town),
              ),
        )
        .join("") +
      "<h3>Сумка</h3>" +
      bag("equip", "Надеть") +
      "<p>Меняйте вещи в городе. Победы повышают мастерство надетых вещей. Оружие даёт атаку и умение, доспех — лечение, обувь — рывок.</p>" +
      button("Как играть", "help"),
  );
}
function bank() {
  screen = bank;
  const p = me();
  show(
    "Склад · " + names[p.zone],
    "<p>Вещи в хранилище защищены. В каждом городе свой склад.</p>" +
      p.banks[p.zone]
        .map((n, i) =>
          n ? row(item(i) + " ×" + n, desc(i), button("Взять", "take", i)) : "",
        )
        .join("") +
      "<h3>Сумка</h3>" +
      bag("store", "Оставить"),
  );
}
function forge() {
  screen = forge;
  show(
    "Кузница",
    recipes
      .map((r, i) =>
        row(
          item(i),
          skills[i] +
            "<br>" +
            r
              .map((v, j) =>
                v ? items[j + 8] + " " + me().bag[j + 8] + "/" + v : "",
              )
              .filter(Boolean)
              .join(" · "),
          button(
            "Создать",
            "craft",
            i,
            "",
            r.some((v, j) => v > me().bag[j + 8]),
          ),
        ),
      )
      .join(""),
  );
}
function market() {
  screen = market;
  const p = me();
  show(
    "Аукцион · " + names[p.zone],
    "<p>Выкуп по фиксированной цене · " +
      p.coins +
      " ◈</p>" +
      button("Обновить лоты", "refresh") +
      (net.world.orders
        .map((o) =>
          row(
            item(o.item),
            o.price + " ◈",
            button(o.owner === p.id ? "Снять" : "Купить", "buy", o.id),
          ),
        )
        .join("") || "<p>В этом городе ещё нет предложений.</p>") +
      '<h3>Продажа · цена за единицу</h3><input id="price" type="number" value="15" min="1" max="9999">' +
      bag("sell", "Выставить"),
  );
}
const details = [
  "Город · кузница и торговля",
  "Город · кузница и торговля",
  "Безопасная зона · ясень, руда",
  "Безопасная зона · руда, кристаллы",
  "Полная потеря вещей в PvP",
  "Подземелье группы · страж склепа",
  "Рейд · владыка горы, 2100 HP",
];
function atlas() {
  screen = atlas;
  const z = me().zone;
  show(
    "Соляные пути",
    "<p>Вы здесь · " +
      names[z] +
      "</p>" +
      roads[z]
        .map((i) =>
          row(
            '<i class="tile" style="background-image:url(assets/' +
              ["town", "town", "valley", "land2", "land1", "floor", "boss"][i] +
              '.webp)"></i>' +
              names[i],
            details[i],
            button(i === 4 ? "Риск" : "В путь", i === 4 ? "warn" : "travel", i),
          ),
        )
        .join("") +
      "<p>Янтарск ↔ Медовый луг ↔ Северный кряж ↔ Иней. С луга можно спуститься в склеп, с кряжа — в рейд.</p>" +
      button("Как играть", "help"),
  );
}
function help() {
  show(
    "Путеводитель",
    "<p>Сначала откройте сумку и выберите оружие. Карта ведёт на Медовый луг. Подойдите к зелёной метке и нажмите «Собрать». Удерживайте атаку для сближения. После боя вернитесь к кузнецу.</p><p>WASD · движение, пробел · атака, Q · оружие, Shift · обувь, E · броня. Получайте мастерство за убийства. Смерть от монстра возвращает домой без потерь.</p><p>Вступите в группу до входа в подземелье. На Чёрном броду игроки разных городов могут убивать друг друга. Союзники по клану и группе защищены. Уберите ценности на склад.</p>",
  );
}
function group() {
  screen = group;
  const p = me();
  show(
    "Союзы · " + net.world.roster.length + " в мире",
    "<p>" +
      net.status +
      " · Фракция " +
      names[p.faction] +
      " · +4 ◈ за победы на родной территории.</p>" +
      (net.world.town
        ? button(
            "Присягнуть · " + names[p.zone],
            "faction",
            "",
            "primary",
            p.faction === p.zone,
          ) +
          '<h3>Открытый клан</h3><input id="clan" placeholder="Общее имя до 16 букв" maxlength="16">' +
          button("Создать / вступить", "clan") +
          button("Покинуть", "quit")
        : "") +
      "<h3>Путники</h3>" +
      net.world.roster
        .map((a) =>
          row(
            "№ " + Number(a.id) + " · " + names[a.faction],
            names[a.zone] +
              " · " +
              String(a.clan || "Без клана").replace(/[^а-яёa-z0-9 -]/giu, "") +
              (a.party ? " · Отряд " + Number(a.party) : ""),
            p.id === a.id
              ? a.party
                ? button("Выйти", "join", 0)
                : "Вы"
              : button("В отряд", "join", Number(a.id), "", p.zone === 4),
          ),
        )
        .join("") +
      button("Обновить", "refresh") +
      (!serverURL && !location.search.includes("server")
        ? "<p>Прямое соединение WebRTC раскрывает сетевые адреса. Приглашайте друзей. Данные гостя сохраняются у ведущего. Оставьте его вкладку открытой.</p>" +
          (net.code
            ? '<input id="link" readonly value="' +
              location.origin +
              location.pathname +
              "?room=" +
              net.code +
              '">' +
              button("Скопировать ссылку", "copy", "", "primary")
            : net.status === "Личный мир"
              ? button("Открыть мир друзьям", "open", "", "primary")
              : "")
        : ""),
  );
}
panel.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  let op = b.dataset.do,
    i = Number(b.dataset.value),
    value;
  if (op === "help") return help();
  if (op === "close") return panel.close();
  if (op === "copy") {
    $("link").select();
    navigator.clipboard?.writeText($("link").value);
    return;
  }
  if (op === "open" || op === "connect") {
    net.open(op === "connect" ? room : undefined);
    panel.close();
    return;
  }
  if (op === "refresh") return screen();
  if (op === "warn")
    return show(
      "Чёрный брод",
      "<p>При гибели от игрока он получит всю экипировку, сумку и монеты. Склад и мастерство останутся у вас.</p>" +
        button("Войти в PvP", "travel", 4, "primary"),
    );
  if (op === "sell") value = Number($("price").value);
  if (op === "clan") value = $("clan").value;
  if (op === "quit") {
    op = "clan";
    value = "";
  }
  net.send({ op, i, value });
  if (op === "travel") panel.close();
  else
    setTimeout(() => {
      if (panel.open) screen?.();
    }, 160);
};
$("hero").onclick = $("inventory").onclick = inventory;
$("group").onclick = group;
$("atlas").onclick = $("portal").onclick = atlas;
$("forge").onclick = forge;
$("quest").onclick = market;
$("change").onclick = bank;
$("gather").onclick = () => net.send({ op: "gather" });
let last = 0,
  sent = 0,
  seq;
function frame(t) {
  const dt = Math.min(0.06, (t - last) / 1000);
  last = t;
  if (t - sent >= 48) {
    sent = t;
    net.send({ op: "input", ...readInput() });
  }
  net.tick(dt);
  const s = net.world,
    p = s.me;
  if (seq !== p.seq) {
    seq = p.seq;
    if (p.message) notify(p.message);
  }
  document.body.classList.toggle("town", s.town);
  document.body.dataset.role = p.role;
  const text = (k, v) => {
    if ($(k).textContent !== String(v)) $(k).textContent = v;
  };
  text("zone", names[p.zone]);
  text("role", items[p.gear[0]] || "Кулаки");
  text(
    "goal",
    s.town
      ? "Город · " + names[p.faction]
      : p.zone === 4
        ? "⚠ PvP · потеря вещей"
        : p.zone > 4
          ? s.mobs.length
            ? "Врагов · " + s.mobs.length
            : "Зачищено"
          : "Сбор · безопасная зона",
  );
  text("coins", p.coins);
  text("hp", Math.ceil(p.hp) + " / " + p.max);
  text("mp", Math.floor(p.mp) + " / 100");
  const xp = p.xp[p.gear[0]] || 0,
    level = Math.floor(Math.sqrt(xp / 5));
  text("level", level);
  $("life").style.width = (p.hp / p.max) * 100 + "%";
  $("energy").style.width = p.mp + "%";
  $("xp").style.width =
    ((xp - level * level * 5) / (5 + 10 * level)) * 100 + "%";
  $("gather").hidden = !s.nodes.length;
  p.cd.forEach((v, i) => {
    const b = $("actions").children[i];
    b.disabled = i > 0 && p.gear[[0, 0, 2, 1][i]] < 0;
    b.firstChild.textContent = i && v > 0 ? Math.ceil(v) : "";
  });
  render(
    s,
    s.players.find((a) => a.id === p.id),
    t / 1000,
  );
  requestAnimationFrame(frame);
}
if (/^[a-f0-9]{12}$/.test(room) && !serverURL)
  show(
    "Приглашение",
    "<p>Войти в мир друга? Ведущий хранит ваш прогресс в этом мире. Прямое соединение раскрывает сетевые адреса.</p>" +
      button("Войти", "connect", "", "primary"),
  );
requestAnimationFrame(frame);
