/* Planet War: pixel drawing
   The canvas, plus hard-pixel drawing helpers: single pixels, lines, thick lines, rings. */

const cv = document.getElementById("game"),
  ctx = cv.getContext("2d");
ctx.imageSmoothingEnabled = false;

const px = (x, y, c) => {
  ctx.fillStyle = c;
  ctx.fillRect(x | 0, y | 0, 1, 1);
};
function line(x0, y0, x1, y1, c) {
  x0 |= 0;
  y0 |= 0;
  x1 |= 0;
  y1 |= 0;
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0),
    sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  ctx.fillStyle = c;
  for (let n = 0; n < 2000; n++) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}
function ring(cx, cy, r, c) {
  const n = Math.round(r * 6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    px(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), c);
  }
}
function thick(x0, y0, x1, y1, c, w) {
  for (let o = -(w >> 1); o <= w >> 1; o++) line(x0, y0 + o, x1, y1 + o, c);
}
