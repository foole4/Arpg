import { clamp } from "./combat.js";
const canvas = document.querySelector("canvas"),
  c = canvas.getContext("2d");
const art = [
  "hero",
  "imp",
  "mage",
  "boss",
  "floor",
  "town",
  "role0",
  "role1",
  "land0",
  "land1",
  "land2",
  "land3",
].map((name) => {
  const img = new Image();
  img.src = "assets/" + name + ".webp";
  return img;
});
let w, h, dpr, shade;
function resize() {
  dpr = Math.min(2, devicePixelRatio);
  w = canvas.clientWidth;
  h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  shade = c.createRadialGradient(
    w / 2,
    h / 2,
    0,
    w / 2,
    h / 2,
    Math.hypot(w, h) * 0.54,
  );
  shade.addColorStop(0, "#00000000");
  shade.addColorStop(0.58, "#05081825");
  shade.addColorStop(1, "#030612ef");
}
resize();
new ResizeObserver(resize).observe(canvas);
const tau = 2 * Math.PI;
function disc(x, y, r, color, line = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function glow(x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  disc(x, y, r, g);
}
function sprite(p, me, t) {
  const index = p.type === undefined ? 0 : p.type + 1;
  const size = [99, 67, 74, 134][index];
  const image = art[p.role ? 5 + p.role : index];
  c.save();
  c.translate(p.x, p.y);
  c.save();
  c.scale(1, 0.44);
  glow(0, 0, size * 0.64, "#000");
  disc(0, 0, size * 0.34, "#04041580");
  if (p === me) {
    disc(0, 0, 42, "#73efffba", 2);
    disc(0, 0, 38, "#b4ffff99", 1);
  }
  c.restore();
  if (!index) glow(0, -29, 70, "#44dcff60");
  if (p.frozen > 0 || p.chill > 0) glow(0, -18, 57, "#70faff");
  c.scale(p.face, 1);
  const bob = Math.sin(t * (p.walk ? 15 : 3) + p.x * 0.02);
  c.translate(0, bob * (p.walk ? 4 : 1.6));
  if (p.walk) c.rotate(bob * 0.065);
  if (p.flash > 0) {
    c.translate(-p.flash * 50, 0);
    c.rotate(-p.flash);
  }
  if (p.cd?.[0] > 0.18) {
    const swing = Math.sin((p.cd[0] - 0.18) * 12);
    c.translate(15 * swing, -4 * swing);
    c.rotate(0.32 * swing);
  }
  if (p.immune > 0) c.globalAlpha = 0.66;
  if (image.naturalWidth)
    c.drawImage(
      image,
      -size * (index ? 0.5 : 0.425),
      -size * 0.79,
      size,
      size * 0.89,
    );
  if (p.frozen > 0) disc(0, -18, 29, "#4abaff6b");
  c.restore();
  if (index || p !== me) {
    const width = index === 3 ? 92 : 39;
    const x = p.x - width / 2,
      y = p.y - size * 0.79 - 8;
    c.fillStyle = "#140e16";
    c.fillRect(x - 2, y - 2, width + 4, 7);
    c.fillStyle = index ? "#ef493b" : "#4ae4bc";
    c.fillRect(x, y, (width * p.hp) / p.max, 3);
    if (index === 3) label("Владыка пепла", p.x, y - 9, "#ffd484", 16);
  }
}
function label(value, x, y, color, size) {
  c.font = "bold " + size + "px Georgia";
  c.textAlign = "center";
  c.lineWidth = 3;
  c.strokeStyle = "#100c12";
  c.strokeText(value, x, y);
  c.fillStyle = color;
  c.fillText(value, x, y);
}
function fx(f) {
  const u = 1 - f.left / f.time;
  c.save();
  c.translate(f.x, f.y);
  c.globalAlpha = Math.min(1, 2 * (1 - u));
  if (f.type === "text") label(f.label, 0, -54 - u * 45, f.color, 22);
  if (f.type === "loot") {
    for (let j = 0; j < 7; j++) {
      const x = Math.cos(j * 2.7) * 30 * u,
        y = Math.sin(j * 2.7) * 30 * u - 40 * Math.sin(Math.PI * u);
      glow(x, y, 12, "#ffc844");
      disc(x, y, 3, "#ffec88");
    }
  }
  if (f.type === "slash") {
    c.rotate(f.a + u * 1.6 - 0.8);
    for (let i = 0; i < 22; i++) {
      c.beginPath();
      c.arc(0, 0, 72 + i * 1.35, -1.7 + i * 0.037, 1.35 - i * 0.023);
      c.strokeStyle = i === 16 ? "#fffece" : i > 14 ? "#ffce4177" : "#ff770f45";
      c.lineWidth = i === 16 ? 4 : 2;
      c.stroke();
    }
  }
  if (f.type === "bolt") {
    c.translate(0, -32);
    c.rotate(f.a);
    const color = f.green ? "#65ffac" : "#ff7629";
    const x = u * f.r;
    glow(x, 0, 31, color);
    disc(x, 0, 6, "#fff4bf");
    for (let i = 1; i < 10; i++)
      disc(x - i * 5, Math.sin(i + u * 7) * 4, 6 - i * 0.5, color);
  }
  if (f.type === "dash") {
    c.rotate(f.a);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = "#c087ffab";
      c.fillRect(i * 6, (i - 5) * 6, 146 - i * 7, 3);
    }
  }
  if (["blast", "heal", "ice"].includes(f.type)) {
    const r = { blast: 135, heal: 52, ice: 215 }[f.type] * Math.sqrt(u);
    const color = { blast: "#ff5825", heal: "#68ff8c", ice: "#6ceaff" }[f.type];
    disc(0, 0, r, color + "45");
    disc(0, 0, r, color, 4);
    for (let i = 0; i < 32; i++) {
      c.rotate(tau / 32);
      c.beginPath();
      c.moveTo(r * 0.62, -4);
      c.lineTo(r * (i % 2 ? 0.91 : 1.1), 0);
      c.lineTo(r * 0.48, 5);
      c.fillStyle = color + "a0";
      c.fill();
    }
  }
  c.restore();
}
export function render(s, me, t) {
  const size = s.size || 1200;
  const scale = s.town
    ? Math.max(w, h) / 1200
    : Math.max(w / size, h / size, Math.min(w, h) / (w > h ? 550 : 470));
  const dx = clamp(w / 2 - me.x * scale, w - size * scale, 0),
    dy = clamp(
      h * (s.town && w > h ? 0.65 : 0.5) - me.y * scale,
      h - size * scale,
      0,
    );
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = "#0a111c";
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(dx, dy);
  c.scale(scale, scale);
  if (s.town) {
    document.getElementById("city").style.transform =
      "translate(" +
      (dx + 600 * scale - w / 2) +
      "px," +
      (dy + 600 * scale - h * (w > h ? 0.65 : 0.5)) +
      "px)";
    if (art[5].naturalWidth) c.drawImage(art[5], 0, 0, 1200, 1200);
    c.fillStyle = "#10132940";
    c.fillRect(0, 0, 1200, 1200);
  } else if (s.sites) {
    const land = art[8 + s.tier];
    if (land.naturalWidth)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) {
          c.save();
          c.translate((i + (i % 2)) * 520, (j + (j % 2)) * 520);
          c.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
          c.drawImage(land, 0, 0, 521, 521);
          c.restore();
        }
    c.fillStyle = "#03122240";
    c.fillRect(0, 0, size, size);
    for (const site of s.sites) {
      const hue = site.done ? "#55ffa0" : "#ffd176";
      glow(site.x, site.y, 132, hue + "65");
      disc(site.x, site.y, 102, hue, 2);
      for (let i = 0; i < 12; i++) {
        const a = t * 0.45 + (i * tau) / 12;
        disc(site.x + Math.cos(a) * 92, site.y + Math.sin(a) * 92, 3, hue);
      }
      label(
        site.done ? "✓" : "✦",
        site.x,
        site.y + 8 + 5 * Math.sin(t * 3),
        hue,
        48,
      );
    }
    for (const box of s.chests)
      if (!box.done) {
        glow(box.x, box.y, 58, "#ffbf4499");
        c.fillStyle = "#603315";
        c.fillRect(box.x - 17, box.y - 13, 34, 26);
        c.strokeStyle = "#ffcb64";
        c.lineWidth = 3;
        c.strokeRect(box.x - 17, box.y - 13, 34, 26);
        label("◆", box.x, box.y + 6, "#ffdf88", 18);
      }
  } else if (art[4].naturalWidth) c.drawImage(art[4], 0, 0, 1200, 1200);
  if (s.trap) {
    const { x, y, left } = s.trap;
    const color = s.tier === 2 ? "#58dfff" : "#ff5522";
    disc(x, y, 110, color + "35");
    disc(x, y, 110, color, 3);
    disc(x, y, 110 * (1 - left / 1.35), color + "85");
  }
  for (const m of s.mobs)
    if (m.wind > 0) {
      disc(m.x, m.y, 135, "#ff290e42");
      disc(m.x, m.y, 135, "#ff6743", 3);
      disc(m.x, m.y, 135 * (1 - m.wind / 1.05), "#ff442957");
    }
  for (const p of [...s.mobs, ...s.players].sort((a, b) => a.y - b.y))
    if (p.hp > 0) sprite(p, me, t);
  for (const b of s.shots) {
    glow(b.x, b.y, 29, "#f300ff");
    disc(b.x, b.y, 7, "#ffcaff");
  }
  for (const f of s.fx) fx(f);
  for (let i = 0; i < 65; i++) {
    const x = 600 + 520 * Math.sin(i * 31.7) + 14 * Math.sin(t + i),
      y = 1200 - ((i * 71 + t * (9 + (i % 9))) % 1200);
    disc(x, y, 1 + (i % 3) * 0.38, "#ffc65cba");
  }
  c.restore();
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  if (me.hp < me.max * 0.3) {
    c.strokeStyle = "#a2132090";
    c.lineWidth = 12;
    c.strokeRect(0, 0, w, h);
  }
  if (s.sites) {
    const x = w - 56,
      y = h < 490 ? 126 : 185;
    disc(x, y, 41, "#070e1ece");
    disc(x, y, 41, "#c49b58", 1);
    function dot(p, color, r) {
      disc(x + (p.x - 1300) / 45, y + (p.y - 1300) / 45, r, color);
    }
    for (const site of s.sites) dot(site, site.done ? "#476563" : "#ffd264", 4);
    for (const box of s.chests) if (!box.done) dot(box, "#e99653", 2);
    for (const m of s.mobs) dot(m, "#ff413a", 3);
    for (const p of s.players) dot(p, p === me ? "white" : "cyan", 3);
  }
  // Mark enemies outside the visible arena.
  for (const m of s.mobs) {
    const x = m.x * scale + dx,
      y = m.y * scale + dy;
    if (x > 0 && x < w && y > 0 && y < h) continue;
    c.save();
    c.translate(clamp(x, 14, w - 14), clamp(y, 14, h - 14));
    c.rotate(Math.atan2(y - h / 2, x - w / 2));
    c.beginPath();
    c.moveTo(7, 0);
    c.lineTo(-5, 5);
    c.lineTo(-5, -5);
    c.fillStyle = "#ff724d";
    c.fill();
    c.restore();
  }
}
