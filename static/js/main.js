/* Planet War: main loop
   The 60 fps animation loop (draw order: background, home planets, ships behind each
   battlefield, the planet, ships in front, debris, smoke, shots, explosions) and button wiring. */

function frame() {
  tick++;
  const due = timers.filter((t) => t.due <= tick);
  timers = timers.filter((t) => t.due > tick);
  due.forEach((t) => t.fn());
  const ox = shake ? Math.round((Math.random() * 2 - 1) * shake) : 0,
    oy = shake ? Math.round((Math.random() * 2 - 1) * shake) : 0;
  shake = shake > 0.4 ? shake * 0.86 : 0;
  ctx.setTransform(1, 0, 0, 1, ox, oy);
  ctx.fillStyle = "#07060d";
  ctx.fillRect(-10, -10, W + 20, H + 20);
  drawBackground();
  const live = ships.filter((s) => s.alive);
  live.forEach(orbit);
  if (PL) {
    planet(PL.home, 40, 135);
    planet(PL.enemy, 440, 135);
  }
  FIELDS.forEach((fd, i) => {
    const here = live.filter((s) => s.fi === i).sort((a, b) => a.y - b.y);
    here.filter((s) => Math.sin(s.a) < 0).forEach(drawShip);
    if (PL) planet(PL.field, fd.x, fd.y);
    if (owner[i]) ring(fd.x, fd.y, 43, GLOW[owner[i]][0]);
    here.filter((s) => Math.sin(s.a) >= 0).forEach(drawShip);
  });
  debris = debris.filter((d) => {
    if (d.sheet) {
      const frame = fleetArt.breakup_ticks_60fps.findLastIndex(t => t <= d.age);
      if (d.age++ >= 82) return false;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(d.x),Math.round(d.y));
      if (d.flip) ctx.scale(-1,1);
      ctx.drawImage(d.sheet,frame*128,d.row*80,128,80,-64,-40,128,80);
      ctx.restore();
      return true;
    }
    d.x += d.vx;
    d.y += d.vy;
    d.vx *= 0.985;
    d.vy *= 0.985;
    d.r += d.vr;
    d.life--;
    ctx.save();
    ctx.globalAlpha = d.life < 30 ? 0.5 : 1;
    ctx.translate(Math.round(d.x), Math.round(d.y));
    ctx.rotate(Math.round(d.r * 8) / 8);
    if (d.face < 0) ctx.scale(-1, 1);
    ctx.drawImage(
      d.img,
      d.sx,
      d.sy,
      d.sw,
      d.sh,
      (-d.sw / 2) | 0,
      (-d.sh / 2) | 0,
      d.sw,
      d.sh,
    );
    ctx.restore();
    if (d.life % 6 === 0) px(d.x, d.y, "#ff8933");
    return d.life > 0;
  });
  smoke = smoke.filter((m) => {
    m.life--;
    m.y -= 0.05;
    px(m.x, m.y, m.life > 14 ? "#8a86a8" : m.life > 7 ? "#555170" : "#2f2c46");
    return m.life > 0;
  });
  shots = shots.filter(stepShot);
  drawPlanetaryStrikes();
  booms = booms.filter((b) => {
    b.t++;
    const r = b.big ? b.t / 1.6 : b.t / 3,
      max = b.big ? 24 : 9;
    const c =
      b.t < 4
        ? "#fff6c2"
        : b.t < 10
          ? "#ffb347"
          : b.t < 16
            ? "#ff5a3c"
            : "#6a2a3a";
    if (b.t < 4) {
      ctx.fillStyle = c;
      ctx.fillRect(b.x - 1, b.y - 1, b.big ? 4 : 3, b.big ? 4 : 3);
    }
    const n = b.big ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + b.t * 0.05;
      px(
        Math.round(b.x + Math.cos(a) * r),
        Math.round(b.y + Math.sin(a) * r),
        c,
      );
    }
    return b.t < max;
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const headless = false,
  labels = {},
  room = "/rooms/" + location.pathname.split("/").pop();
let launched = false,
  ended = false,
  starting = 0,
  syncing = false,
  submitting = false;
let matchState,
  screenKey = "",
  formKey = "",
  serverOffset = 0;
let draftRevision = 0,
  savedRevision = 0,
  draftTimer,
  draftPending = null,
  draftSaving = false,
  draftError = "";
let roundLogKey = "",
  departures = [];

function drawPlanetaryStrikes() {
  if (!matchState?.battle || matchState.stage !== "battle") return;
  for (const ship of departures) {
    const duration = 50,
      progress = Math.min(1, tick / duration),
      field = FIELDS[ship.fi];
    const targetX = ship.side === "p" ? 440 : 40;
    const x = field.x + (targetX - field.x) * progress,
      y = field.y + (135 - field.y) * progress;
    if (progress < 1) {
      const sprite = shipSprite(
        ship.side,
        ship.ci,
        ship.family || "original",
        Math.floor(tick / 15) % 2,
      );
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      if (ship.side === "e") ctx.scale(-1, 1);
      ctx.drawImage(sprite, (-sprite.width / 2) | 0, (-sprite.height / 2) | 0);
      ctx.restore();
      px(x - (ship.side === "p" ? 8 : -8), y, GLOW[ship.side][0]);
    } else if (!ship.exploded) {
      ship.exploded = true;
      booms.push({ x: targetX, y: 135, t: 0, big: true });
      shake = Math.max(shake, 5);
    }
  }
}

function animate(now) {
  if (ended) return;
  const fighting =
    (matchState?.stage === "battle" && matchState.battle) ||
    (matchState && !matchState.rulesVersion);
  if (launched && fighting && now >= starting) {
    if (state === "ready") {
      tick = 0;
      start();
    }
    const target = Math.floor((now - starting) * 0.06);
    for (let i = 0; i < 120 && tick < target && state !== "over"; i++) frame();
  } else if (launched) frame();
  if (fighting && now < starting)
    $("status").textContent =
      "Starting in " + Math.ceil((starting - now) / 1000);
  updateCountdown();
  requestAnimationFrame(animate);
}

function updateCountdown() {
  if (!matchState?.rulesVersion || matchState.stage === "battle" || ended) {
    $("countdown").textContent = "";
    return;
  }
  const seconds = Math.max(
    0,
    Math.ceil((matchState.deadline - Date.now() - serverOffset) / 1000),
  );
  $("countdown").textContent = seconds + "s";
  $("countdown").classList.toggle("urgent", seconds <= 10);
}

function showTraits(g) {
  for (const side of ["p", "e"]) {
    const list = $("traits" + side.toUpperCase());
    list.replaceChildren();
    const equipped = g.traits?.[side];
    if (!equipped?.length) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = g.rulesVersion
        ? "Two traits hidden until the first battle."
        : "Traits were not used in this match.";
      list.append(note);
      continue;
    }
    for (const id of equipped) {
      const trait = TRAITS[id];
      if (!trait) continue;
      const card = document.createElement("div"),
        name = document.createElement("strong"),
        description = document.createElement("small");
      card.className = "equipped-trait";
      name.textContent = trait.name;
      description.textContent = trait.description;
      card.append(name, description);
      list.append(card);
    }
    if (side !== g.mine && g.rulesVersion) {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent =
        "Last revealed traits. Changes appear when the next battle starts.";
      list.append(note);
    }
  }
}

function showPlayers(g) {
  for (const side of ["p", "e"]) {
    labels[side] = side === g.mine ? "You" : "Enemy";
    const name = g.names[side] + (side === g.mine ? " (you)" : "");
    document.querySelector(".matchbar ." + side).textContent = name;
    const card = document.querySelector(".plan." + side);
    card.setAttribute("aria-label", name);
    card.querySelector("h2").textContent = name;
    const family = g.families?.[side];
    $("planet" + side.toUpperCase()).textContent = g.health
      ? (family ? FAMILIES[family].name + " · " : "") +
        "Homeworld · " +
        g.health[side] +
        " HP"
      : "Starting fleet";
  }
  showTraits(g);
  $("turnLabel").textContent = g.rulesVersion
    ? (g.rulesVersion >= 3 ? "Round " : "Turn ") + g.round
    : "Original match";
}

function showShips(g) {
  const battle = g.stage === "battle" ? g.battle : null;
  const key = g.rulesVersion
    ? g.round + ":" + g.stage + ":" + (battle?.seed || "")
    : String(g.seed);
  if (screenKey === key) return;
  screenKey = key;
  const plan = battle?.plan || g.fleets || g.plan;
  if (!plan) return;
  for (const side of ["p", "e"]) {
    PLAN[side] = plan[side];
    EQUIPPED[side] = battle?.traits?.[side] || g.traits?.[side] || [];
    FAMILY_BY_SIDE[side] =
      battle?.families?.[side] || g.families?.[side] || "original";
  }
  SINGLE_ROUND = g.rulesVersion === 3;
  FIRST_STRIKE_FIELDS = battle?.firstStrikeFields || [true, true];
  FIELD_ROUNDS = battle?.fieldRounds || [1, 1];
  REPLAY = g.rulesVersion >= 3 && battle ? battle.events : null;
  REPLAY_FRAMES = battle?.frames || 0;
  departures = (battle?.departures || []).map((ship) => ({
    ...ship,
    exploded: false,
  }));
  seed = battle?.seed || g.seed || 1;
  tick = 0;
  reset();
  frame();
  starting = performance.now() + (battle?.start || g.start || g.now) - g.now;
  launched = true;
}

function shipOrders(kind = "ships") {
  const selected = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  document
    .querySelectorAll("#orderFields input[type=number]")
    .forEach((input) => {
      if ((input.dataset.order || "ships") !== kind) return;
      selected[Number(input.dataset.field)][Number(input.dataset.ship)] =
        Number(input.value);
    });
  return selected;
}

function chosenTraits() {
  return [
    ...document.querySelectorAll("#orderFields input[type=checkbox]:checked"),
  ].map((input) => input.value);
}

function editableSetup(g = matchState) {
  return g?.rulesVersion >= 3 && g.round === 1 && g.stage === "deploy";
}
function selectedFamily(g = matchState) {
  return editableSetup(g)
    ? document.querySelector("#roundFamilies input:checked")?.value ||
        g.families?.[g.mine] ||
        "original"
    : g.families?.[g.mine] || "original";
}
function selectedTraits(g = matchState) {
  return editableSetup(g)
    ? [...document.querySelectorAll("#roundTraits input:checked")].map(
        (input) => input.value,
      )
    : g.traits[g.mine];
}

function createInitialChoices(g) {
  $("initialChoices").hidden = !editableSetup(g);
  if ($("initialChoices").hidden) return;
  $("roundFamilies").replaceChildren();
  $("roundTraits").replaceChildren();
  const family = g.draft?.family || g.families?.[g.mine] || "original",
    traits = g.draft?.traits || g.traits[g.mine];
  for (const [id, definition] of Object.entries(FAMILIES)) {
    const label = document.createElement("label"),
      input = document.createElement("input"),
      text = document.createElement("span");
    label.className = "family-option";
    input.type = "radio";
    input.name = "roundFamily";
    input.value = id;
    input.checked = id === family;
    text.textContent = definition.name;
    label.append(input, text);
    $("roundFamilies").append(label);
  }
  for (const [id, trait] of Object.entries(TRAITS)) {
    const label = document.createElement("label"),
      input = document.createElement("input"),
      text = document.createElement("span");
    const name = document.createElement("strong"),
      description = document.createElement("small");
    label.className = "trait-option";
    input.type = "checkbox";
    input.value = id;
    input.checked = traits.includes(id);
    name.textContent = trait.name;
    description.textContent = trait.description;
    text.append(name, description);
    label.append(input, text);
    $("roundTraits").append(label);
  }
}

function updateOrderBudget() {
  const g = matchState;
  if (!g || g.stage === "battle" || g.phase === "ended") return false;
  if (editableSetup(g)) {
    const family = selectedFamily(g);
    for (const input of document.querySelectorAll("#roundTraits input")) {
      const allowed = traitAllowed(input.value, family);
      input.parentElement.hidden = !allowed;
      if (!allowed) input.checked = false;
    }
  }
  const locked = submitting || g.submitted[g.mine];
  $("ordersForm")
    .querySelectorAll("input")
    .forEach((input) => (input.disabled = locked));
  let valid = true,
    text = "";
  if (g.stage === "traits") {
    const selected = chosenTraits(),
      current = g.traits[g.mine];
    const changes = selected.filter((id) => !current.includes(id)).length;
    valid = selected.length === 2 && changes <= g.swapLimit;
    text =
      selected.length +
      " / 2 traits selected · " +
      changes +
      " / " +
      g.swapLimit +
      " switches";
    document
      .querySelectorAll("#orderFields input[type=checkbox]")
      .forEach((input) => {
        input.disabled = locked || (!input.checked && selected.length >= 2);
      });
    $("submitOrders").textContent = changes ? "Confirm traits" : "Keep traits";
  } else {
    const chosen = shipOrders(),
      attacks = shipOrders("attacks");
    const family = selectedFamily(g),
      traits = selectedTraits(g);
    const costs = chosen.map((row) =>
      row.reduce(
        (sum, count, ci) =>
          sum +
          count *
            (g.stage === "deploy"
              ? shipCost(ci, traits, family)
              : getShip(ci, family).cost),
        0,
      ),
    );
    const amounts = [
      ...document.querySelectorAll("#orderFields input[type=number]"),
    ];
    valid = amounts.every((input) => input.checkValidity());
    if (g.stage === "deploy" && g.rules.sharedEnergy) {
      const attackCost = attacks
        .flatMap((row) =>
          row.map((count, ci) => count * getShip(ci, family).cost),
        )
        .reduce((sum, cost) => sum + cost, 0);
      const spent = costs[0] + costs[1] + attackCost;
      const counts = chosen.map(
        (row, fi) =>
          g.fleets[g.mine][fi].length +
          row.reduce((sum, n) => sum + n, 0) -
          attacks[fi].reduce((sum, n) => sum + n, 0),
      );
      valid =
        valid &&
        spent <= g.energy &&
        counts.every((count) => count <= g.rules.shipLimit);
      text =
        spent +
        " / " +
        g.energy +
        " energy · " +
        FIELDS.map(
          (field, fi) =>
            field.name +
            ": " +
            counts[fi] +
            " / " +
            g.rules.shipLimit +
            " ships",
        ).join(" · ");
      for (const input of document.querySelectorAll(
        "#orderFields input[data-order=ships]",
      )) {
        const fi = Number(input.dataset.field),
          ci = Number(input.dataset.ship);
        const room =
          g.rules.shipLimit -
          g.fleets[g.mine][fi].length +
          attacks[fi].reduce((sum, n) => sum + n, 0);
        input.max = String(
          Math.max(
            0,
            Math.min(room, Math.floor(g.energy / shipCost(ci, traits, family))),
          ),
        );
      }
      valid = valid && amounts.every((input) => input.checkValidity());
    } else if (g.stage === "attack" && g.rulesVersion >= 4) {
      const held = chosen.filter((row, fi) =>
        g.fleets[g.mine][fi].length > row.reduce((a,b) => a+b, 0)).length;
      text = (costs[0]+costs[1]) + " planet damage · " + held + " held · " + held + " trait swaps";
      $("submitOrders").textContent = costs.some(Boolean) ? "Confirm planetary strike" : "Station all ships";
    } else if (g.stage === "attack" && !g.rules.attackPerBattlefield) {
      valid = valid && costs[0] + costs[1] <= 5;
      text = "Attack energy: " + (costs[0] + costs[1]) + " / 5";
    } else {
      const limits = g.stage === "deploy" ? g.energy : [5, 5];
      valid = valid && costs.every((cost, fi) => cost <= limits[fi]);
      text = FIELDS.map(
        (field, fi) =>
          field.name + ": " + costs[fi] + " / " + limits[fi] + " energy",
      ).join(" · ");
    }
  }
  if (editableSetup(g)) {
    const traits = selectedTraits(g);
    valid = valid && traits.length === 2 && !!FAMILIES[selectedFamily(g)];
    if (traits.length !== 2) text += " · Choose exactly two traits";
    document
      .querySelectorAll("#roundTraits input")
      .forEach(
        (input) =>
          (input.disabled = locked || input.parentElement.hidden || (!input.checked && traits.length >= 2)),
      );
    document
      .querySelectorAll("#roundFamilies input")
      .forEach((input) => (input.disabled = locked));
  }
  $("orderBudget").textContent = text;
  $("orderBudget").classList.toggle("invalid", !valid);
  $("submitOrders").disabled = !valid || locked;
  showDraftStatus(valid);
  return valid;
}

function showDraftStatus(valid = true) {
  const g = matchState;
  $("draftStatus").hidden = !g || g.rulesVersion < 3 || g.stage !== "deploy";
  if ($("draftStatus").hidden) return;
  $("draftStatus").textContent = g.submitted[g.mine]
    ? "Plan locked."
    : !valid
      ? "Invalid plan. Timeout will use your last saved valid plan."
      : draftError ||
        (draftSaving || draftPending || draftRevision > savedRevision
          ? "Saving your plan…"
          : "Plan saved. Timeout will confirm this plan.");
}

function queueDraft() {
  if (
    submitting ||
    !updateOrderBudget() ||
    matchState.rulesVersion < 3 ||
    matchState.stage !== "deploy" ||
    matchState.submitted[matchState.mine]
  )
    return;
  draftError = "";
  draftRevision++;
  draftPending = {
    action: "draft",
    round: matchState.round,
    ships: shipOrders(),
    attacks: shipOrders("attacks"),
    revision: draftRevision,
  };
  if (editableSetup())
    Object.assign(draftPending, {
      family: selectedFamily(),
      traits: selectedTraits(),
    });
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 200);
  showDraftStatus();
}

async function saveDraft() {
  if (draftSaving || !draftPending) return;
  const pending = draftPending;
  draftPending = null;
  draftSaving = true;
  showDraftStatus();
  try {
    await api(room, pending);
    if (matchState?.round === pending.round)
      savedRevision = Math.max(savedRevision, pending.revision);
  } catch (error) {
    if (
      matchState?.round === pending.round &&
      matchState.stage === "deploy" &&
      !matchState.submitted[matchState.mine]
    )
      draftError = "Plan not saved: " + error.message;
  } finally {
    draftSaving = false;
    updateOrderBudget();
    if (draftPending) saveDraft();
  }
}

function createTraitChoices(g) {
  const container = document.createElement("div");
  container.className = "trait-options";
  for (const [id, trait] of Object.entries(TRAITS)) {
    if (!traitAllowed(id, selectedFamily(g))) continue;
    const label = document.createElement("label"),
      input = document.createElement("input");
    const text = document.createElement("span"),
      name = document.createElement("strong"),
      description = document.createElement("small");
    label.className = "trait-option";
    input.type = "checkbox";
    input.value = id;
    input.checked = g.traits[g.mine].includes(id);
    name.textContent = trait.name;
    description.textContent = trait.description;
    text.append(name, description);
    label.append(input, text);
    container.append(label);
  }
  $("orderFields").append(container);
}

function createShipChoices(g, draft = g.draft) {
  const family = selectedFamily(g),
    traits = selectedTraits(g);
  FIELDS.forEach((field, fi) => {
    const fieldset = document.createElement("fieldset"),
      legend = document.createElement("legend");
    fieldset.className = "ship-orders";
    legend.textContent = field.name;
    fieldset.append(legend);
    const kinds = g.rulesVersion === 3 ? ["ships", "attacks"] : ["ships"];
    for (const kind of kinds) {
      const attacking = kind === "attacks" || g.stage === "attack";
      if (g.rulesVersion >= 3) {
        const heading = document.createElement("h3");
        heading.textContent = attacking ? "Planetary strike" : "Buy ships";
        fieldset.append(heading);
        if (
          attacking &&
          (!g.fleets[g.mine][fi].length ||
            g.fleets[g.mine === "p" ? "e" : "p"][fi].length)
        ) {
          const note = document.createElement("p");
          note.className = "note";
          note.textContent =
            g.fleets[g.mine === "p" ? "e" : "p"][fi].length ? "Enemy control" : "Unclaimed";
          fieldset.append(note);
          continue;
        }
      }
      FAMILIES[family].ships.forEach((ship, ci) => {
        const label = document.createElement("label"),
          text = document.createElement("span"),
          input = document.createElement("input");
        const cost = attacking ? ship.cost : shipCost(ci, traits, family);
        const available = g.fleets[g.mine][fi].filter(
          (unit) => shipClass(unit) === ci,
        ).length;
        text.textContent = ship.name + " · " + cost + (attacking && g.rulesVersion >= 4 ? " damage · " + available + " available" : " energy");
        input.type = "number";
        input.min = "0";
        input.step = "1";
        input.value = String(draft?.[kind]?.[fi]?.[ci] || 0);
        input.dataset.field = fi;
        input.dataset.ship = ci;
        input.dataset.order = kind;
        input.setAttribute(
          "aria-label",
          field.name +
            " " +
            (g.rulesVersion >= 3 ? (attacking ? "attack " : "deploy ") : "") +
            ship.name,
        );
        input.max = String(
          attacking
            ? available
            : Math.floor(
                (g.rules.sharedEnergy ? g.energy : g.energy[fi]) / cost,
              ),
        );
        label.append(text, input);
        fieldset.append(label);
      });
    }
    $("orderFields").append(fieldset);
  });
}

function showOrders(g) {
  $("orders").hidden =
    !g.rulesVersion || g.stage === "battle" || g.phase === "ended";
  if ($("orders").hidden) return;
  const key =
    g.round + ":" + g.stage + (g.stage === "traits" ? ":" + g.swapLimit : "");
  if (key !== formKey) {
    clearTimeout(draftTimer);
    draftPending = null;
    draftError = "";
    draftRevision = g.draft?.revision || 0;
    savedRevision = draftRevision;
    formKey = key;
    $("orderFields").replaceChildren();
    $("orderNotice").textContent = "";
    createInitialChoices(g);
    if (g.stage === "traits") {
      $("ordersTitle").textContent = "Traits for next round";
      $("ordersHelp").textContent =
        "You exclusively control " +
        g.swapLimit +
        " battleworld" +
        (g.swapLimit === 1 ? "" : "s") +
        ". Only battleworlds with your ships and no enemy ships count. Keep both traits or switch up to " +
        g.swapLimit +
        ". Changes stay hidden until the next battle.";
      createTraitChoices(g);
    } else {
      $("ordersTitle").textContent =
        g.stage === "deploy"
          ? g.rulesVersion >= 3
            ? "Plan round " + g.round
            : "Deploy reinforcements"
          : "Planetary strike";
      $("ordersHelp").textContent =
        g.rulesVersion >= 4
          ? g.stage === "deploy"
            ? "Spend up to 20 energy across both battleworlds. Fleets fight until one side remains or both are destroyed. Choose planetary strikes after combat."
            : "Enter how many ships to send to the enemy planet. They deal damage and are lost. The rest stay stationed. Sending every ship leaves that world unclaimed. Each world you keep allows one trait swap."
          : g.rulesVersion >= 3
          ? "Spend up to 20 energy across both battlefields. Buy reinforcements or launch planetary strikes from a battlefield you exclusively controlled at the start of the round. Attacking ships leave before combat; the lowest-HP ships of each type go first. Unused energy expires."
          : g.stage === "deploy"
            ? "Deploy ships to either battlefield. " +
              (g.rules.carryEnergy
                ? "Each battlefield gains 10 energy per turn; unused energy carries over. "
                : "Each battlefield resets to 10 energy per turn. ") +
              "Orders stay hidden until both players confirm."
            : "Send surviving ships to damage the enemy planet. Each deals its normal energy cost in damage, then is lost. Leave a ship behind to retain control for trait swaps.";
      $("submitOrders").textContent =
        g.stage === "deploy"
          ? g.rulesVersion >= 3
            ? "Confirm plan"
            : "Confirm deployment"
          : "Confirm planetary strike";
      createShipChoices(g);
    }
  }
  if (g.submitted[g.mine])
    $("orderNotice").textContent =
      "Orders confirmed. Waiting for your opponent.";
  else if (!submitting)
    $("orderNotice").textContent =
      g.rulesVersion >= 3 && g.stage === "deploy"
        ? "You and your opponent plan at the same time. Confirm early or let the timer lock your saved plan."
        : "Confirm within 60 seconds. Timeout keeps your traits or sends no ships.";
  updateOrderBudget();
}

function showRoundLog(g) {
  const logs = g.roundLog || [],
    key = logs.map((log) => log.round + ":" + log.departures?.length).join(",");
  if (roundLogKey === key) return;
  roundLogKey = key;
  if (!logs.length) return;
  $("roundLog").replaceChildren();
  for (const log of [...logs].reverse()) {
    const details = document.createElement("details"),
      title = document.createElement("summary"),
      body = document.createElement("div");
    details.className = "round-entry";
    details.open = log === logs[logs.length - 1];
    title.textContent = "Round " + log.round;
    body.className = "round-result";
    const mine = g.mine,
      enemy = mine === "p" ? "e" : "p";
    const hits = (log.events || []).filter((event) => event.type === "hit");
    const lost = (side) =>
      Math.max(
        0,
        (log.plan?.[side] || []).flat().length -
          (log.survivors?.[side] || []).flat().length,
      );
    const summary = document.createElement("p");
    summary.textContent =
      "You lost " +
      lost(mine) +
      " ships · Enemy lost " +
      lost(enemy) +
      " ships · " +
      hits.length +
      " hits";
    body.append(summary);
    for (const [side, label] of [
      [mine, "You"],
      [enemy, "Enemy"],
    ]) {
      const line = document.createElement("p");
      line.className = "round-side " + side;
      const damage = log.homeDamage?.[side] || 0;
      line.textContent =
        label +
        ": " +
        (log.healthAfter?.[side] ?? g.health[side]) +
        " homeworld HP" +
        (damage ? " (−" + damage + ")" : "");
      body.append(line);
    }
    const fields = document.createElement("div");
    fields.className = "round-fields";
    FIELDS.forEach((field, fi) => {
      const tile = document.createElement("div"),
        name = document.createElement("strong"),
        count = document.createElement("span");
      name.textContent = field.name;
      const own = log.survivors?.[mine]?.[fi]?.length || 0,
        foe = log.survivors?.[enemy]?.[fi]?.length || 0;
      count.textContent =
        own +
        " yours · " +
        foe +
        " enemy" +
        (own && foe
          ? " · Contested"
          : own
            ? " · Your control"
            : foe
              ? " · Enemy control"
              : " · Unclaimed");
      tile.append(name, count);
      fields.append(tile);
    });
    body.append(fields);
    const events = document.createElement("ul");
    events.className = "round-events";
    for (const event of (log.events || []).filter(
      (event) =>
        event.type === "hit" || (event.type === "shot" && event.missed),
    )) {
      const id = event.type === "hit" ? event.target : event.ship;
      const unit =
        log.plan?.p?.flat().find((ship) => ship.id === id) ||
        log.plan?.e?.flat().find((ship) => ship.id === id);
      if (!unit) continue;
      const own = log.plan[mine].flat().some((ship) => ship.id === id);
      const item = document.createElement("li");
      item.textContent =
        (own ? "Your " : "Enemy ") +
        getShip(unit.ci, unit.family || "original").name +
        (event.type === "shot"
          ? " missed."
          : " took " +
            event.damage +
            " damage" +
            (event.dead ? " and was destroyed." : "."));
      events.append(item);
    }
    if (events.children.length) body.append(events);
    details.append(title, body);
    $("roundLog").append(details);
  }
}

function applyMatch(g) {
  if (
    matchState &&
    (g.version < matchState.version ||
      (g.version === matchState.version && g.now < matchState.now))
  )
    return;
  matchState = g;
  serverOffset = g.now - Date.now();
  showPlayers(g);
  showRoundLog(g);
  if (g.phase === "ended") {
    document.querySelector(".meta").hidden = true;
    if (g.fleets) showShips(g);
    $("orders").hidden = true;
    $("countdown").textContent = "";
    ended = true;
    $("confirm").close();
    $("status").className = "pill";
    $("status").textContent = "Battle complete";
    $("overT").textContent = g.result;
    $("overS").textContent = g.detail;
    $("over").classList.add("on");
    $("log").textContent = "Saved to battle log.";
    return;
  }
  if (g.phase !== "live") {
    location.replace("/lobby");
    return;
  }
  showShips(g);
  showOrders(g);
  showShipGuide();
  if (g.stage === "battle" && !g.battle) {
    $("status").textContent = "Starting battle";
    $("log").textContent =
      "Both deployments are locked. Enemy traits reveal when combat starts.";
  }
  if (g.rulesVersion && g.stage !== "battle") {
    const titles = {
      deploy: g.rulesVersion >= 3 ? "Planning" : "Deployment",
      attack: "Planetary strike",
      traits: "Trait selection",
    };
    $("status").textContent = titles[g.stage];
    $("status").className = "pill ready";
    $("log").textContent =
      (g.rulesVersion >= 3 ? "Round " : "Turn ") +
      g.round +
      " · " +
      titles[g.stage];
  }
}

async function sync() {
  if (ended || syncing) return;
  syncing = true;
  try {
    applyMatch(await api(room));
  } catch (e) {
    $("log").textContent = e.message;
  } finally {
    syncing = false;
  }
}

$("ordersForm").addEventListener("input", (event) => {
  if (event.target.closest("#initialChoices")) {
    const draft = { ships: shipOrders(), attacks: shipOrders("attacks") };
    $("orderFields").replaceChildren();
    createShipChoices(matchState, draft);
    showShipGuide();
  }
  queueDraft();
});
$("ordersForm").onsubmit = async (event) => {
  event.preventDefault();
  if (submitting || $("submitOrders").disabled) return;
  const g = matchState;
  const body = { action: g.stage, round: g.round };
  if (g.stage === "traits") body.traits = chosenTraits();
  else body.ships = shipOrders();
  if (g.rulesVersion >= 3 && g.stage === "deploy") {
    body.attacks = shipOrders("attacks");
    body.revision = draftRevision;
    if (editableSetup(g)) {
      body.family = selectedFamily();
      body.traits = selectedTraits();
    }
    clearTimeout(draftTimer);
    draftPending = null;
  }
  submitting = true;
  updateOrderBudget();
  try {
    applyMatch(await api(room, body));
  } catch (error) {
    $("orderNotice").textContent = error.message;
  } finally {
    submitting = false;
    updateOrderBudget();
  }
};
function showShipGuide() {
  if (!matchState) return;
  const family = selectedFamily();
  $("shipStats").innerHTML = FAMILIES[family].ships
    .map(
      (ship) =>
        "<p><strong>" +
        ship.name +
        "</strong> · " +
        ship.hp +
        " HP · " +
        ship.cost +
        " energy<br>" +
        (ship.attackText || ship.attack || ship.dmg + " damage") +
        "</p>",
    )
    .join("");
}
setInterval(sync, 900);
sync();
requestAnimationFrame(animate);
function back() {
  if (ended) {
    location.replace("/");
    return;
  }
  if (!$("confirm").open) $("confirm").showModal();
}
history.pushState({}, "", location.href);
addEventListener("popstate", () => {
  history.pushState({}, "", location.href);
  back();
});
$("back").onclick = back;
$("stay").onclick = () => $("confirm").close();
$("leave").onclick = async () => {
  $("leave").disabled = true;
  try {
    await api(room, { action: "leave" });
    ended = true;
    location.replace("/");
  } catch (e) {
    $("confirm").close();
    $("log").textContent = e.message;
    $("leave").disabled = false;
  }
};
