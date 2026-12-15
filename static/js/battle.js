/* Server combat rules and browser replay. */

function reset() {
  if (!headless) deployment();
  timers = [];
  tick = 0;

  R = mulberry(seed);
  battleEvents = [];
  ships = [];
  shots = [];
  smoke = [];
  booms = [];
  debris = [];
  owner = [null, null];
  round = 0;
  shake = 0;
  FIELDS.forEach((fd, fi) => {
    for (const side of ["p", "e"])
      PLAN[side][fi].forEach((entry, k, arr) => {
        const persistent = typeof entry === "object",
          ci = persistent ? entry.ci : entry;
        const family =
          (persistent && entry.family) || FAMILY_BY_SIDE[side] || "original";
        const max = persistent
          ? (entry.max ?? shipHP(ci, EQUIPPED[side], family))
          : shipHP(ci, EQUIPPED[side], family);
        const hp = persistent ? (entry.hp ?? max) : max,
          id = persistent ? entry.id : side + "-" + fi + "-" + k;
        ships.push({
          id,
          side,
          ci,
          family,
          fi,
          k,
          persistent,
          a: (k * TAU) / arr.length + (side === "e" ? Math.PI / 4 : 0) + fi,
          x: fd.x,
          y: fd.y,
          face: side === "p" ? 1 : -1,
          hp,
          max,
          alive: hp > 0,
          flash: 0,
          kick: 0,
        });
      });
  });
  if (!headless) for (let i = 0; i < 3; i++) ships.forEach(orbit);
  setOwner();
  state = "ready";
  if (headless) return;
  $("over").classList.remove("on");
  ui("Waiting for the round.");
  hud();
}
const alive = (side, fi) =>
  ships.filter(
    (s) => s.alive && s.side === side && (fi === undefined || s.fi === fi),
  );
function start() {
  if (state !== "ready") return;
  state = "running";
  ui("Fleets engaged.");
  if (!Array.isArray(REPLAY)) {
    later(nextRound, 300);
    return;
  }
  const byId = new Map(ships.map((ship) => [ship.id, ship]));
  for (const event of REPLAY) {
    if (event.type === "end") continue;
    timers.push({
      due: Math.max(1, event.frame),
      fn: () => {
        if (event.type === "round") {
          round = event.round;
          ui("Round " + round + ": fleets open fire.");
        }
        if (event.type === "shot") {
          const shooter = byId.get(event.ship),
            target = byId.get(event.target);
          if (shooter && target) {
            const art = fleetAttack(shooter.family,shooter.ci,shooter.side);
            if (!art) fire(shooter, target, 0);
            else if (shooter.artRound !== round) {
              // One sheet sequence already contains all projectiles in this volley.
              shooter.artRound = round;
              shots.push({kind:"fleet",s:shooter,t:target,art,age:0});
            }
          }
        }
        if (event.type === "hit") {
          const target = byId.get(event.target);
          if (target) hit(target, target.hp - event.hp, event.ship);
        }
      },
    });
  }
  const end =
    REPLAY_FRAMES || REPLAY.find((event) => event.type === "end")?.frame || 1;
  timers.push({ due: end, fn: finish });
}
const contested = () =>
  [0, 1].filter((i) => alive("p", i).length && alive("e", i).length);
function nextRound() {
  const open = contested();
  if (!open.length) return finish();
  round++;
  record({ type: "round", round });
  const first = ["p", "e"].filter((side) =>
    EQUIPPED[side].includes("first-strike"),
  );
  let remaining = open.length;
  const endField = () => {
    if (--remaining) return;
    setOwner();
    hud();
    if (SINGLE_ROUND) finish();
    else nextRound();
  };
  ui("Round " + round + ": fleets open fire.");
  for (const fi of open) {
    if (round === 1 && FIRST_STRIKE_FIELDS[fi] && first.length === 1) {
      const side = first[0],
        foe = side === "p" ? "e" : "p";
      later(
        () =>
          later(endField, volley([foe], contested().includes(fi) ? [fi] : [])),
        volley([side], [fi]),
      );
    } else later(endField, volley(["p", "e"], [fi]));
  }
}
function volley(sides, fields) {
  let longest = 0;
  for (const fi of fields)
    for (const side of sides) {
      const foe = side === "p" ? "e" : "p",
        targets = alive(foe, fi),
        n = { 0: 0, 1: 0, 2: 0 };
      if (!targets.length) continue;
      for (const ship of alive(side, fi)) {
        const delay = FIRE_AT[ship.ci] + n[ship.ci]++ * 120;
        // Lock one target when the first dart launches, even if the escort
        // loses its warship while the remaining darts are in flight.
        let lock;
        const spotting = ship.family === "delta" && ship.ci === 2 &&
          EQUIPPED[side].includes("spotter");
        for (const attack of attacksFor(ship, targets)) {
          const at = delay + attack.delay;
          longest = Math.max(longest, at);
          later(() => {
            if (spotting && !lock) {
              const enemies = alive(foe, fi);
              if (!enemies.length) return;
              const escorted = alive(side, fi).some(s => s.family === "delta" && s.ci === 0);
              lock = escorted
                ? enemies.reduce((a,b) => b.hp < a.hp ? b : a)
                : attack.target;
            }
            const damage = typeof attack.damage === "function" ? attack.damage() : attack.damage;
            fire(ship, lock || attack.target, damage, attack.carry);
          }, at);
        }
      }
    }
  return longest + 1100;
}
function attacksFor(ship, targets) {
  const c = getShip(ship.ci, ship.family),
    foe = ship.side === "p" ? "e" : "p";
  const roll = (damage) =>
    R() >= missChance(EQUIPPED[ship.side], EQUIPPED[foe])
      ? Math.round(damage * 100) / 100
      : 0;
  const pick = () => targets[Math.floor(R() * targets.length)];
  const attack = (target, damage, delay = 0, carry = false) => ({
    target,
    damage,
    delay,
    carry,
  });
  if (ship.family === "delta" && ship.ci === 1) {
    const weakest = [...targets]
      .sort((a, b) => a.hp - b.hp || a.k - b.k)
      .slice(0, 2);
    return Array.from({ length: 4 }, (_, i) =>
      attack(weakest[i % weakest.length], roll(c.dmg), i * 120),
    );
  }
  if (ship.family === "delta" && ship.ci === 2) {
    const target = pick();
    return Array.from({ length: 4 }, (_, i) =>
      attack(target, roll(c.dmg), i * 120),
    );
  }
  const engagement =
    Math.max(1, FIELD_ROUNDS[ship.fi] || 1) + (SINGLE_ROUND ? 0 : round - 1);
  // Miss rolls stay independent. Evaluate the ramp at launch so kills
  // earlier in this volley count. Each simulation contains one battle.
  const haloDamage = (splash = false) => {
    const kills = EQUIPPED[ship.side].includes("kill-charge")
      ? ships.filter(s => s.fi === ship.fi && s.side === foe && !s.alive).length
      : 0;
    const percent = Math.min(200, 80 + 20 * (engagement - 1) + 8 * kills);
    const hundredths = Math.round(c.dmg * percent);
    return (splash ? Math.round(hundredths / 2) : hundredths) / 100;
  };
  const haloRoll = () => roll(1) ? haloDamage : 0;
  if (ship.family === "halo" && ship.ci < 2) {
    const pool = [...targets],
      attacks = [],
      count = ship.ci === 0 ? 4 : 3;
    for (let i = 0; i < count && pool.length; i++) {
      const [target] = pool.splice(Math.floor(R() * pool.length), 1);
      attacks.push(attack(target, haloRoll(), i * 80));
    }
    return attacks;
  }
  const target = pick(),
    damage = ship.family === "halo" ? haloRoll() : roll(c.dmg);
  const formation = ships.filter(
    (unit) => unit.side === foe && unit.fi === ship.fi,
  );
  const index = formation.indexOf(target);
  if (ship.family === "delta") {
    const behind = formation[index + 1];
    return [
      attack(target, damage),
      ...(behind?.alive ? [attack(behind, damage)] : []),
    ];
  }
  if (ship.family === "halo") {
    const neighbors = [formation[index - 1], formation[index + 1]].filter(
      (unit) => unit?.alive,
    );
    return [
      attack(target, damage),
      ...neighbors.map((unit) => attack(unit, damage ? () => haloDamage(true) : 0)),
    ];
  }
  return [attack(target, damage, 0, true)];
}
function fire(s, t, damage, carry = false) {
  record({
    type: "shot",
    ship: s.id,
    target: t.id,
    family: s.family,
    damage,
    missed: damage === 0,
  });
  const col = GLOW[s.side][0];
  if (s.family === "halo") {
    shots.push({
      kind: "beam",
      s,
      t,
      col,
      age: 0,
      charge: 18,
      dur: 16,
      dmg: damage,
    });
    return;
  }
  if (s.family === "delta" && s.ci === 2) {
    shots.push({ kind: "bolt", s, t, col, age: 0, dur: 9, dmg: damage });
    return;
  }
  if (s.family === "delta" && s.ci === 1) {
    shots.push({
      kind: "missile",
      s,
      t,
      col,
      age: 0,
      dur: 38,
      bend: 14,
      dmg: damage,
    });
    return;
  }
  if (s.ci === 2)
    for (let k = 0; k < 3; k++)
      shots.push({
        kind: "bolt",
        s,
        t,
        col,
        age: -k * 5,
        dur: 9,
        dmg: k === 2 ? damage : 0,
        carry,
      });
  if (s.ci === 1)
    for (let k = 0; k < 2; k++)
      shots.push({
        kind: "missile",
        s,
        t,
        col,
        age: -k * 9,
        dur: 38,
        bend: (k ? 1 : -1) * (14 + Math.random() * 10),
        dmg: k === 0 ? damage : 0,
        carry,
      });
  if (s.ci === 0)
    shots.push({
      kind: "beam",
      s,
      t,
      col,
      age: 0,
      charge: 30,
      dur: 20,
      dmg: damage,
      carry,
    });
}
function impact(shot) {
  if (!shot.carry) {
    hit(shot.t, shot.dmg, shot.s.id);
    return;
  }
  let target = shot.t,
    damage = shot.dmg;
  while (target && damage > 0) {
    const spent = target.alive ? Math.min(target.hp, damage) : 0;
    if (spent) hit(target, spent, shot.s.id);
    damage = Math.round((damage - spent) * 100) / 100;
    if (!damage) break;
    const remaining = alive(shot.s.side === "p" ? "e" : "p", shot.s.fi);
    target = remaining[Math.floor(R() * remaining.length)];
  }
}
function setOwner() {
  owner = FIELDS.map((_, i) => {
    const p = alive("p", i).length,
      e = alive("e", i).length;
    return p && !e ? "p" : e && !p ? "e" : null;
  });
}
function record(event) {
  if (!Array.isArray(REPLAY)) battleEvents.push({ frame: tick, ...event });
}
function finish() {
  setOwner();
  const pf = owner.filter((o) => o === "p").length,
    ef = owner.filter((o) => o === "e").length;
  const pAll = alive("p").length,
    eAll = alive("e").length;
  const win =
    pf !== ef
      ? pf > ef
        ? "p"
        : "e"
      : pAll === eAll
        ? null
        : pAll > eAll
          ? "p"
          : "e";
  state = "over";
  record({ type: "end" });
  if (headless) {
    const survivors = Object.fromEntries(
      ["p", "e"].map((side) => [
        side,
        FIELDS.map((_, fi) =>
          alive(side, fi).map((s) =>
            s.persistent
              ? { id: s.id, ci: s.ci, family: s.family, hp: s.hp, max: s.max }
              : s.ci,
          ),
        ),
      ]),
    );
    outcome = {
      win,
      frames: tick,
      rounds: round,
      left: { p: pAll, e: eAll },
      survivors,
      events: battleEvents,
    };
    return;
  }
  ui("Battle complete.");
  hud();
  sync();
}
function hit(t, dmg, source) {
  if (!t.alive || !dmg) return;
  const before = t.hp;
  t.hp = Math.max(0, Math.round((t.hp - dmg) * 100) / 100);
  record({
    type: "hit",
    ship: source,
    target: t.id,
    hp: t.hp,
    damage: Math.round((before - t.hp) * 100) / 100,
    dead: t.hp === 0,
  });
  if (headless) {
    t.alive = t.hp > 0;
    return;
  }
  t.flash = 12;
  t.kick = -4;
  later(hud, 0);
  booms.push({ x: Math.round(t.x), y: Math.round(t.y), t: 0, big: false });
  if (!t.hp) die(t);
}
function die(t) {
  window.dispatchEvent(new CustomEvent("planetwar:cue", { detail: "impact" }));
  t.alive = false;
  booms.push({ x: Math.round(t.x), y: Math.round(t.y), t: 0, big: true });
  shake = Math.max(shake, t.ci === 0 ? 7 : t.ci === 1 ? 4 : 2.5);
  if (fleetSheets[t.family]?.breakup.naturalWidth) {
    debris.push({sheet:fleetSheets[t.family].breakup,row:fleetRow(t.ci,t.side),
      x:t.x,y:t.y,flip:t.face !== (t.side === "p" ? 1 : -1),age:0});
    return;
  }
  const img = shipSprite(t.side, t.ci, t.family, 0),
    w2 = Math.ceil(img.width / 2),
    h2 = Math.ceil(img.height / 2);
  for (const [sx, sy] of [
    [0, 0],
    [w2, 0],
    [0, h2],
    [w2, h2],
  ]) {
    const dir = (sx ? 1 : -1) * t.face;
    debris.push({
      img,
      face: t.face,
      sx,
      sy,
      sw: w2,
      sh: h2,
      x: t.x + (sx ? w2 / 2 : -w2 / 2) * t.face,
      y: t.y + (sy ? h2 / 2 : -h2 / 2),
      vx: dir * (0.3 + Math.random() * 0.6),
      vy: (sy ? 1 : -1) * (0.2 + Math.random() * 0.5),
      r: 0,
      vr: (Math.random() - 0.5) * 0.15,
      life: 90,
    });
  }
}
