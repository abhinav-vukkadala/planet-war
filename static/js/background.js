/* Planet War: background
   Quiet space behind the battle: two star layers, nebula dust, a shooting star, a distant freighter.
   None of it affects the battle. */

const far = Array.from({ length: 110 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    b: Math.random(),
  })),
  near = Array.from({ length: 35 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    tw: Math.random() < 0.4,
  }));
const neb = document.createElement("canvas");
neb.width = W;
neb.height = H;
{
  const n = neb.getContext("2d");
  for (const [cx, cy, r, c] of [
    [120, 60, 90, "#1a1330"],
    [380, 215, 110, "#131a33"],
    [330, 40, 60, "#1d1228"],
  ]) {
    for (let i = 0; i < 1400; i++) {
      const a = Math.random() * TAU,
        d = Math.sqrt(Math.random()) * r;
      const x = (cx + Math.cos(a) * d * 1.4) | 0,
        y = (cy + Math.sin(a) * d * 0.7) | 0;
      if ((x + y) % 2) continue;
      n.fillStyle = c;
      n.fillRect(x, y, 1, 1);
    }
  }
}
let meteor = null,
  nextMeteor = 240,
  freighter = { x: W + 20, y: 150, on: false },
  nextFreighter = 120;
function drawBackground() {
  const nx = (tick * 0.01) % W;
  ctx.drawImage(neb, -nx, 0);
  ctx.drawImage(neb, W - nx, 0);
  for (const s of far) {
    s.x -= 0.02;
    if (s.x < 0) s.x += W;
    px(s.x, s.y, s.b > 0.75 ? "#5d5a80" : "#2c2a45");
  }
  for (const s of near) {
    s.x -= 0.06;
    if (s.x < 0) s.x += W;
    const tw = s.tw && ((tick + ((s.y * 13) | 0)) >> 5) % 4 === 0;
    px(s.x, s.y, tw ? "#ffffff" : "#9894c0");
  }
  if (--nextFreighter <= 0 && !freighter.on) {
    freighter = { x: W + 10, y: 20 + Math.random() * 230, on: true };
  }
  if (freighter.on) {
    freighter.x -= 0.12;
    const x = Math.round(freighter.x),
      y = Math.round(freighter.y);
    ctx.fillStyle = "#3d3b58";
    ctx.fillRect(x, y, 6, 2);
    ctx.fillStyle = "#55537a";
    ctx.fillRect(x + 1, y - 1, 3, 1);
    if ((tick >> 5) % 2) px(x + 6, y, "#ff5a3c");
    if (x < -10) {
      freighter.on = false;
      nextFreighter = 1200 + Math.random() * 1200;
    }
  }
  if (--nextMeteor <= 0 && !meteor) {
    meteor = { x: 60 + Math.random() * 400, y: -4, life: 0 };
  }
  if (meteor) {
    meteor.life++;
    meteor.x -= 2.2;
    meteor.y += 1.3;
    for (let j = 0; j < 9; j++)
      px(
        meteor.x + j * 2.2 * 0.5,
        meteor.y - j * 1.3 * 0.5,
        j < 2 ? "#ffffff" : j < 5 ? "#b9b5e0" : "#4a4770",
      );
    if (meteor.life > 45) {
      meteor = null;
      nextMeteor = 420 + Math.random() * 600;
    }
  }
}
