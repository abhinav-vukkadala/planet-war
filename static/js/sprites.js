/* Planet War: sprites
   Planet sheet loading and recoloring, and the ship sprite generator. Ships are drawn in code,
   2 animation frames per class per team, stored in SPR[team][class][frame]. */

// ---------- planets ----------
function recolor(img, pal) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  try {
    const d = x.getImageData(0, 0, c.width, c.height),
      p = d.data,
      to = pal.map(hex);
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      let b = 0,
        bd = 1e9;
      for (let k = 0; k < SRC.length; k++) {
        const s = SRC[k],
          dd =
            (p[i] - s[0]) ** 2 +
            (p[i + 1] - s[1]) ** 2 +
            (p[i + 2] - s[2]) ** 2;
        if (dd < bd) {
          bd = dd;
          b = k;
        }
      }
      p[i] = to[b][0];
      p[i + 1] = to[b][1];
      p[i + 2] = to[b][2];
    }
    x.putImageData(d, 0, 0);
  } catch (e) {}
  return c;
}
const sheet = new Image();
let PL = null,
  F = 80,
  N = 1;
sheet.onload = () => {
  F = sheet.height;
  N = Math.max(1, Math.floor(sheet.width / F));
  PL = {
    home: sheet,
    enemy: recolor(sheet, PAL.enemy),
    field: recolor(sheet, PAL.field),
  };
};
sheet.src = "/games/assets/planet.png";
function planet(img, cx, cy) {
  if (!PL) return;
  const f = Math.floor(tick / 16) % N;
  ctx.drawImage(
    img,
    f * F,
    0,
    F,
    F,
    Math.round(cx - F / 2),
    Math.round(cy - F / 2),
    F,
    F,
  );
}

// ---------- ships ----------
function grid(c, ci) {
  const { L, H: Hh } = c,
    top = ci < 2 ? 3 : 1,
    w = L + 2,
    h = Hh + top + 1;
  const g = Array.from({ length: h }, () => Array(w).fill(null));
  const cy = top + Hh / 2,
    y0s = [];
  for (let i = 0; i < L; i++) {
    const t = i / (L - 1);
    const prof =
      t < 0.12
        ? 0.55 + (t / 0.12) * 0.45
        : t < 0.55
          ? 1
          : 1 - ((t - 0.55) / 0.45) * 0.8;
    const half = Math.max(1, Math.round((prof * Hh) / 2));
    const y0 = Math.round(cy - half),
      y1 = Math.round(cy + half) - 1;
    y0s[i] = y0;
    for (let y = y0; y <= y1; y++) {
      const r = (y - y0) / (y1 - y0 + 1);
      let v = r < 0.3 ? 3 : r < 0.6 ? 2 : 1;
      if (y === y0) v = 4;
      if (y === y1 || i === L - 1) v = 0;
      g[y][i + 2] = v;
    }
    if (i % 6 === 5 && i < L * 0.8)
      for (let y = y0 + 1; y < Math.round(cy); y++) g[y][i + 2] = 1;
  }
  if (ci < 2) {
    const a = Math.round(L * 0.4),
      b = Math.round(L * 0.68);
    for (let i = a; i <= b; i++) {
      const t2 = (i - a) / (b - a),
        dh = t2 < 0.2 || t2 > 0.85 ? 1 : ci === 0 ? 3 : 2;
      for (let k = 1; k <= dh; k++) {
        const y = y0s[i] - k;
        if (y >= 0) g[y][i + 2] = k === dh ? 4 : 3;
      }
    }
    const mid = Math.round((a + b) / 2);
    g[y0s[mid] - 1][mid + 2] = "g";
  }
  const ly = Math.round(cy) + 1;
  for (let i = 3; i < L * 0.78; i += 3)
    if (g[ly] && g[ly][i + 2] !== null)
      g[ly][i + 2] = "L" + (((i / 3) | 0) % 2);
  for (const y of [Math.round(cy) - 1, Math.round(cy)]) {
    g[y][1] = "E";
    g[y][0] = "e";
  }
  return { g, w, h };
}
function familyGrid(c, ci, family) {
  const w = c.L + 4,
    h = c.H + 4,
    cy = (h - 1) / 2,
    g = Array.from({ length: h }, () => Array(w).fill(null));
  if (family === "delta") {
    for (let x = 2; x < w - 2; x++) {
      const half = Math.max(
        1,
        Math.round((1 - (x - 2) / (c.L - 1)) * (c.H / 2 - 1) + 1),
      );
      for (let y = Math.ceil(cy - half); y <= Math.floor(cy + half); y++) {
        if (x < 5 && Math.abs(y - cy) < 1) continue;
        g[y][x] = Math.abs(y - cy) > half - 1 ? 4 : y < cy ? 3 : 1;
      }
      if (x % 5 === 0) g[Math.round(cy)][x] = "L" + (x % 2);
    }
    for (const y of [Math.round(cy) - 2, Math.round(cy) + 2]) {
      g[y][1] = "E";
      g[y][0] = "e";
    }
  } else {
    const cx = (w - 1) / 2,
      rx = c.L / 2,
      ry = c.H / 2;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const dx = (x - cx) / rx,
          dy = (y - cy) / ry,
          r = Math.hypot(dx, dy),
          a = Math.atan2(dy, dx);
        if (
          r > 0.98 ||
          r < 0.56 ||
          (ci > 0 && Math.abs(a) < (ci === 1 ? 0.5 : 1.05))
        )
          continue;
        g[y][x] = r > 0.85 || r < 0.67 ? 4 : y < cy ? 3 : 1;
        if ((x + y) % 6 === 0) g[y][x] = "L" + (x % 2);
      }
    if (ci === 0)
      for (let x = Math.round(cx); x < w - 1; x++)
        g[Math.round(cy)][x] = x > w - 5 ? "g" : 2;
    g[Math.round(cy)][1] = "E";
    g[Math.round(cy)][0] = "e";
  }
  return { g, w, h };
}
function paint(G, side, f, family = "original") {
  const c = document.createElement("canvas");
  c.width = G.w;
  c.height = G.h;
  const x = c.getContext("2d");
  const hu =
      family === "halo"
        ? side === "p"
          ? ["#22213b", "#41405f", "#696886", "#9696b6", "#c4d2df"]
          : ["#302033", "#533b58", "#79557b", "#af85ac", "#e3bad8"]
        : HULL[side],
    gl = GLOW[side];
  G.g.forEach((row, y) =>
    row.forEach((v, i) => {
      if (v === null) return;
      let col;
      if (typeof v === "number") col = hu[v];
      else if (v === "g" || v === "E") col = gl[0];
      else if (v === "e") {
        if (f) return;
        col = gl[1];
      } else col = +v[1] === f ? gl[0] : gl[1];
      x.fillStyle = col;
      x.fillRect(i, y, 1, 1);
    }),
  );
  return c;
}
const SPR = { p: [], e: [] };
const familySprites = {
  original: SPR,
  delta: { p: [], e: [] },
  halo: { p: [], e: [] },
};
for (const [family, data] of Object.entries(FAMILIES))
  data.ships.forEach((c, ci) => {
    const G = family === "original" ? grid(c, ci) : familyGrid(c, ci, family);
    for (const side of ["p", "e"])
      familySprites[family][side][ci] = [
        paint(G, side, 0, family),
        paint(G, side, 1, family),
      ];
  });
const shipSprite = (side, ci, family = "original", frame = 0) =>
  (familySprites[family] || SPR)[side][ci][frame];

// Front tip of a ship, where its weapons fire from.
const nose = (s) => [
  Math.round(s.x + (s.face * shipSprite(s.side, s.ci, s.family, 0).width) / 2),
  Math.round(s.y),
];

// The sheets list small ships first, while the game lists large ships first.
const fleetSheets = {};
const fleetRow = (ci, side) => (2 - ci) * 2 + Number(side === "e");
for (const family of ["delta", "halo"]) {
  const atlas = fleetSheets[family] = {};
  for (const kind of ["ships", "attacks", "breakup"]) {
    const image = atlas[kind] = new Image();
    if (kind === "ships") image.onload = () => {
      for (const side of ["p","e"]) for (const ci of [0,1,2]) {
        const row = fleetRow(ci,side);
        const [w,h] = Object.values(fleetArt.families[family].ships).find(s=>s.row===row).size;
        familySprites[family][side][ci] = [0,1].map(frame => {
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const context = canvas.getContext("2d");
          // The orbit renderer expects all cached hulls facing right.
          if (side === "e") {
            context.translate(w,0);
            context.scale(-1,1);
          }
          context.drawImage(image,frame*48+24-w/2,row*32+16-Math.floor(h/2),w,h,0,0,w,h);
          return canvas;
        });
      }
    };
    image.src = "/games/assets/sprites/" + family + "_" + kind + ".png";
  }
}
function fleetAttack(family,ci,side) {
  if (!fleetSheets[family]?.attacks.naturalWidth) return null;
  const row = fleetRow(ci,side);
  return Object.values(fleetArt.families[family].attacks).find(a=>a.row===row);
}
function drawFleetAttack(context, family, attack, frame) {
  context.imageSmoothingEnabled = false;
  context.drawImage(fleetSheets[family].attacks,frame*200,attack.row*90,200,90,0,0,200,90);
}
