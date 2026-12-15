/* Planet War: ship movement
   Orbits around the battlefield planets, facing, and drawing each ship
   with its blink frame, hit flash, recoil, engine trail and health pips. */

function orbit(s) {
  const o = ORBIT[s.side],
    fd = FIELDS[s.fi];
  const units = alive(s.side, s.fi),
    lead = units[0],
    u = units.indexOf(s);
  s.a += o.v;
  if (s !== lead) {
    const want = lead.a + (u * TAU) / units.length;
    s.a += wrap(want - s.a) * 0.02;
  }
  s.x = fd.x + Math.cos(s.a) * o.rx;
  s.y = fd.y + Math.sin(s.a) * o.ry;
  const vx = -Math.sin(s.a) * o.v;
  if (Math.abs(vx) > 0.0012) s.face = vx > 0 ? 1 : -1;
}
function drawShip(s) {
  if (s.flash > 0 && (s.flash >> 1) % 2) {
    s.flash--;
    return;
  }
  if (s.flash > 0) s.flash--;
  s.kick *= 0.82;

  if (s.ci === 2) {
    s.tr = s.tr || [];
    if (tick % 3 === 0) {
      s.tr.push([s.x - s.face * 6, s.y]);
      if (s.tr.length > 4) s.tr.shift();
    }
    s.tr.forEach((p, i) =>
      px(p[0], p[1], i > s.tr.length - 3 ? GLOW[s.side][0] : GLOW[s.side][1]),
    );
  }
  const fr = Math.floor(tick / 30) % 2,
    img = shipSprite(s.side, s.ci, s.family, fr);
  const x = Math.round(s.x + s.face * s.kick - img.width / 2),
    y = Math.round(s.y - img.height / 2);
  const back = Math.sin(s.a) < 0;
  ctx.save();
  if (back) ctx.globalAlpha = 0.8;
  if (s.face < 0) {
    ctx.translate(x + img.width, y);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
  } else ctx.drawImage(img, x, y);
  ctx.restore();
  const bw = getShip(s.ci, s.family).L,
    bx = Math.round(s.x - bw / 2),
    by = y - 3;
  ctx.fillStyle = "#000";
  ctx.fillRect(bx - 1, by - 1, bw + 1, 3);
  ctx.fillStyle = "#3a3350";
  ctx.fillRect(bx, by, bw, 1);
  ctx.fillStyle = GLOW[s.side][0];
  ctx.fillRect(bx, by, Math.ceil((bw * s.hp) / s.max), 1);
}
