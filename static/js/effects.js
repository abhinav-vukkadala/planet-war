/* Planet War: weapon effects
   Animated attacks: fighter bolt bursts, frigate missiles with smoke, cruiser charge + beam.
   Damage lands when each projectile arrives (see hit() in battle.js). */

function spark(x, y) {
  booms.push({ x: Math.round(x), y: Math.round(y), t: 2, big: false });
}
function stepShot(sh) {
  sh.age++;
  const a = sh.age;
  if (a < 1) return true;
  if (sh.kind === "fleet") {
    const {s,t,art} = sh;
    const [x,y] = art.shooter_anchor;
    const first = art.damage_events[0];
    const [u,v] = art.targets[first.target];
    // Match the first impact to the existing simulation clock, then play the tail.
    const impactTick = s.family === "halo" ? 19 : [31,38,9][s.ci];
    const frame = Math.floor(a <= impactTick
      ? (a-1)*first.frame/(impactTick-1)
      : first.frame+(a-impactTick)*1000/(60*fleetArt.frame_ms_attacks));
    if (frame >= art.frames) return false;
    const dx = t.x-s.x, dy = t.y-s.y;
    const scale = Math.hypot(dx,dy)/Math.hypot(u-x,v-y);
    ctx.save();
    ctx.translate(s.x,s.y);
    ctx.rotate(Math.atan2(dy,dx)-Math.atan2(v-y,u-x));
    ctx.scale(scale,scale);
    ctx.translate(-x,-y);
    drawFleetAttack(ctx,s.family,art,frame);
    ctx.restore();
    return true;
  }
  const tx = sh.t.x,
    ty = sh.t.y;
  if (sh.kind === "bolt") {
    if (a === 1) {
      [sh.x0, sh.y0] = nose(sh.s);
      sh.s.kick = 2;
    }
    const k = Math.min(1, a / sh.dur),
      kt = Math.max(0, k - 0.14);
    line(
      sh.x0 + (tx - sh.x0) * kt,
      sh.y0 + (ty - sh.y0) * kt,
      sh.x0 + (tx - sh.x0) * k,
      sh.y0 + (ty - sh.y0) * k,
      sh.col,
    );
    px(sh.x0 + (tx - sh.x0) * k, sh.y0 + (ty - sh.y0) * k, "#ffffff");
    if (k >= 1) {
      sh.dmg ? impact(sh) : spark(tx, ty);
      return false;
    }
    return true;
  }
  if (sh.kind === "missile") {
    if (a === 1) {
      [sh.x0, sh.y0] = nose(sh.s);
      sh.s.kick = 2;
    }
    const k0 = a / sh.dur,
      k = Math.min(1, k0 * k0 * 0.55 + k0 * 0.45);
    const mx = (sh.x0 + tx) / 2,
      my = (sh.y0 + ty) / 2,
      dx = tx - sh.x0,
      dy = ty - sh.y0,
      L = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / L) * sh.bend,
      cy = my + (dx / L) * sh.bend;
    const x = (1 - k) * (1 - k) * sh.x0 + 2 * (1 - k) * k * cx + k * k * tx,
      y = (1 - k) * (1 - k) * sh.y0 + 2 * (1 - k) * k * cy + k * k * ty;
    if (a % 2 === 0) smoke.push({ x, y, life: 22 });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
    px(x - Math.sign(dx), y, sh.col);
    if (k >= 1) {
      sh.dmg
        ? impact(sh)
        : booms.push({
            x: Math.round(tx),
            y: Math.round(ty),
            t: 0,
            big: false,
          });
      return false;
    }
    return true;
  }
  if (sh.kind === "beam") {
    const s = sh.s,
      [nx, ny] = nose(s);
    if (a <= sh.charge) {
      s.kick = (-a / sh.charge) * 2;
      const r = (a / sh.charge) * 3.2,
        n = 6;
      for (let i = 0; i < n; i++) {
        const an = (i / n) * TAU + a * 0.3;
        px(
          nx + Math.cos(an) * r,
          ny + Math.sin(an) * r,
          (a >> 1) % 2 ? "#ffffff" : sh.col,
        );
      }
      px(nx, ny, "#ffffff");
      return true;
    }
    const b = a - sh.charge;
    if (b === 1) {
      if (sh.dmg) impact(sh);
      shake = Math.max(shake, 2.5);
      s.kick = -3;
    }
    const w = b < sh.dur - 6 ? 3 : 1;
    thick(nx, ny, tx, ty, sh.col, w);
    if (b < sh.dur - 4) line(nx, ny, tx, ty, "#ffffff");
    if (b % 3 === 0)
      spark(tx + (Math.random() * 4 - 2), ty + (Math.random() * 4 - 2));
    return b < sh.dur;
  }
  return false;
}
