class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const page = (html) =>
  new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
const owns = (object, key) => !!object && Object.hasOwn(object, key);

function displayName(user) {
  return "pilot-" + user.slice(0, 7);
}

const TURN_RULES = {
  planetHealth: 30,
  sharedEnergy: true,
  energyPerRound: 20,
  shipLimit: 10,
  carryEnergy: false,
  freeStartingFleet: false,
  attackPerBattlefield: true,
};
const MOVE_MS = 60000;
const sides = ["p", "e"];
const opponent = (side) => (side === "p" ? "e" : "p");
const emptyOrder = () => [
  [0, 0, 0],
  [0, 0, 0],
];
const emptyFleets = () => ({ p: [[], []], e: [[], []] });
const copy = (value) => structuredClone(value);
const shipCount = (fleet, ci) =>
  fleet.filter((ship) => shipClass(ship) === ci).length;
const traitSwapLimit = (data, side) =>
  data.fleets[side].filter(
    (field, fi) => field.length && !data.fleets[opponent(side)][fi].length,
  ).length;

function validatePlan(
  data,
  side,
  ships,
  attacks,
  family = data.families?.[side] || "original",
  traits = data.traits[side],
) {
  let cost = 0;
  ships.forEach((row, fi) => {
    const stationed = data.fleets[side][fi];
    const leaving = attacks[fi];
    if (leaving.some((count, ci) => count > shipCount(stationed, ci))) {
      throw new RequestError(
        "You can only launch ships already stationed on that battlefield.",
      );
    }
    if (leaving.some(Boolean) && data.fleets[opponent(side)][fi].length) {
      throw new RequestError(
        "Planetary strikes require exclusive control at the start of the round.",
      );
    }
    const total =
      stationed.length -
      leaving.reduce((sum, count) => sum + count, 0) +
      row.reduce((sum, count) => sum + count, 0);
    if (total > data.rules.shipLimit) {
      throw new RequestError(
        "Each battlefield can hold at most " +
          data.rules.shipLimit +
          " of your ships, including survivors.",
      );
    }
    cost += row.reduce(
      (sum, count, ci) =>
        sum +
        count * shipCost(ci, traits, family) +
        leaving[ci] * getShip(ci, family).cost,
      0,
    );
  });
  if (cost > data.energy[side])
    throw new RequestError(
      "Deployments and planet attacks must share your 20 energy.",
    );
  return { ships, attacks };
}

function traitPair(value, family = "original") {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    value[0] === value[1] ||
    !value.every((id) => typeof id === "string" && owns(TRAITS, id))
  ) {
    throw new RequestError("Choose exactly two different traits.");
  }
  const invalid = value.find(id => !traitAllowed(id, family));
  if (invalid) {
    const trait = TRAITS[invalid];
    throw new RequestError(trait.name + " is only available to the " +
      FAMILIES[trait.family].name + " family.");
  }
  return [...value];
}

function shipOrder(value) {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 3 &&
        row.every((n) => Number.isSafeInteger(n) && n >= 0),
    )
  ) {
    throw new RequestError("Ship counts must be whole numbers, zero or more.");
  }
  return value.map((row) => [...row]);
}

const sameTraits = (a, b) =>
  a.length === b.length && a.every((id) => b.includes(id));

function familyChoice(value) {
  if (typeof value !== "string" || !owns(FAMILIES, value))
    throw new RequestError("Choose Original, Delta, or Halo.");
  return value;
}

function startingSelection(body) {
  const family = familyChoice(body.family ?? "original"),
    traits = traitPair(body.traits, family);
  const ships = shipOrder(body.ships ?? emptyOrder());
  if (
    ships.some(
      (row) =>
        row.reduce((sum, count) => sum + count, 0) > TURN_RULES.shipLimit,
    )
  ) {
    throw new RequestError(
      "Each battlefield can hold at most 10 of your ships.",
    );
  }
  const cost = ships
    .flatMap((row) =>
      row.map((count, ci) => count * shipCost(ci, traits, family)),
    )
    .reduce((a, b) => a + b, 0);
  if (cost > TURN_RULES.energyPerRound)
    throw new RequestError("Deployments must share your 20 energy.");
  return { family, traits, ships };
}

async function savedPresets(db, user, path, method, body) {
  const record = (row) => ({
    id: row.id,
    name: row.name,
    family: row.family,
    traits: JSON.parse(row.traits),
    ships: JSON.parse(row.ships),
  });
  if (path === "/api/presets") {
    if (method === "GET") {
      const rows = await db
        .prepare("SELECT * FROM presets WHERE account_id=? ORDER BY name,id")
        .bind(user)
        .all();
      return json(rows.results.map(record));
    }
    if (method !== "POST") throw new RequestError("Method not allowed.", 405);
    const selection = startingSelection(body);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 60)
      throw new RequestError("Use a preset name between 1 and 60 characters.");
    const values = [
      name,
      selection.family,
      JSON.stringify(selection.traits),
      JSON.stringify(selection.ships),
    ];
    let row;
    if (body.id != null) {
      if (!Number.isSafeInteger(body.id) || body.id <= 0)
        throw new RequestError("Choose a valid preset.");
      row = await db
        .prepare(
          "UPDATE presets SET name=?,family=?,traits=?,ships=? WHERE id=? AND account_id=? RETURNING *",
        )
        .bind(...values, body.id, user)
        .first();
      if (!row) throw new RequestError("Preset not found.", 404);
    } else {
      row = await db
        .prepare(
          `INSERT INTO presets(name,family,traits,ships,account_id)
        SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM presets WHERE account_id=?)<20 RETURNING *`,
        )
        .bind(...values, user, user)
        .first();
      if (!row)
        throw new RequestError(
          "You can save up to 20 presets. Delete one before saving another.",
        );
    }
    return json(record(row));
  }
  const match = path.match(/^\/api\/presets\/(\d+)$/);
  if (!match) throw new RequestError("Page not found.", 404);
  if (method !== "POST") throw new RequestError("Method not allowed.", 405);
  if (body.action !== "delete")
    throw new RequestError("Choose a preset action.");
  const deleted = await db
    .prepare("DELETE FROM presets WHERE id=? AND account_id=? RETURNING id")
    .bind(Number(match[1]), user)
    .first();
  if (!deleted) throw new RequestError("Preset not found.", 404);
  return json({ deleted: true });
}

function validateMove(data, side, body) {
  const action = body.action === "draft" ? "deploy" : body.action;
  if (action !== data.stage || body.round !== data.round) {
    throw new RequestError("The turn has changed. Refresh your orders.", 409);
  }
  if (data.moves[side])
    throw new RequestError("You already confirmed this phase.", 409);
  if (data.stage === "traits") {
    const traits = traitPair(body.traits, data.families?.[side]);
    const changes = traits.filter(
      (id) => !data.traits[side].includes(id),
    ).length;
    const limit = traitSwapLimit(data, side);
    if (changes > limit) {
      throw new RequestError(
        "You may switch up to " +
          limit +
          " traits based on exclusive battlefield control.",
      );
    }
    return { traits };
  }
  if (!["deploy", "attack"].includes(data.stage))
    throw new RequestError("Wait for the battle to finish.", 409);
  const ships = shipOrder(body.ships);
  if (data.rulesVersion >= 4) {
    if (data.stage === "attack") {
      ships.forEach((row, fi) => {
        if (row.some((n, ci) => n > shipCount(data.fleets[side][fi], ci)) ||
            (row.some(Boolean) && data.fleets[opponent(side)][fi].length))
          throw new RequestError("Only send survivors from a battleworld you control.");
      });
      return { ships };
    }
    if (shipOrder(body.attacks ?? emptyOrder()).flat().some(Boolean))
      throw new RequestError("Choose planetary strikes after combat.");
  }
  if (data.rulesVersion >= 3 && data.stage === "deploy") {
    const currentFamily = data.families?.[side] || "original";
    const initial = data.round === 1 ? data.drafts?.[side] : null;
    const family = familyChoice(
      body.family ?? initial?.family ?? currentFamily,
    );
    const traits = traitPair(
      body.traits ?? initial?.traits ?? data.traits[side],
      family,
    );
    if (
      data.round > 1 &&
      (family !== currentFamily || !sameTraits(traits, data.traits[side]))
    ) {
      throw new RequestError(
        "Your family is locked. Change traits during the trait phase.",
        409,
      );
    }
    return {
      ...validatePlan(
        data,
        side,
        ships,
        shipOrder(body.attacks ?? emptyOrder()),
        family,
        traits,
      ),
      family,
      traits,
    };
  }
  const costs = ships.map((row) =>
    row.reduce(
      (sum, n, ci) =>
        sum +
        n *
          (data.stage === "deploy"
            ? shipCost(ci, data.traits[side])
            : CLS[ci].cost),
      0,
    ),
  );
  if (data.stage === "deploy") {
    const overBudget = data.rules.sharedEnergy
      ? costs[0] + costs[1] > data.energy[side]
      : costs.some((cost, fi) => cost > data.energy[side][fi]);
    if (overBudget) {
      throw new RequestError("That deployment uses more energy than you have.");
    }
    if (
      data.rules.shipLimit &&
      ships.some(
        (row, fi) =>
          row.reduce((sum, count) => sum + count, 0) +
            data.fleets[side][fi].length >
          data.rules.shipLimit,
      )
    ) {
      throw new RequestError(
        "Each battlefield can hold at most " +
          data.rules.shipLimit +
          " of your ships, including survivors.",
      );
    }
  } else {
    const overLimit = data.rules.attackPerBattlefield
      ? costs.some((cost) => cost > 5)
      : costs[0] + costs[1] > 5;
    if (overLimit)
      throw new RequestError(
        data.rules.attackPerBattlefield
          ? "Planetary strikes cost at most 5 energy per battlefield."
          : "Planetary strikes cost at most 5 energy in total.",
      );
    ships.forEach((row, fi) => {
      const stationed = data.fleets[side][fi];
      if (
        row.some(
          (count, ci) => count > stationed.filter((ship) => ship === ci).length,
        )
      ) {
        throw new RequestError(
          "You can only send ships stationed on that battlefield.",
        );
      }
      if (row.some(Boolean) && data.fleets[opponent(side)][fi].length) {
        throw new RequestError(
          "Clear the enemy fleet before attacking from that battlefield.",
        );
      }
    });
  }
  return { ships };
}

function setPhase(data, stage, now) {
  data.stage = stage;
  data.deadline = now + MOVE_MS;
  data.moves = { p: null, e: null };
  if (stage === "deploy" && data.rulesVersion >= 3)
    data.drafts = { p: null, e: null };
}

function revisedPlan(data, side, body, move) {
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) {
    throw new RequestError("Send a valid plan revision.");
  }
  const previous = data.drafts[side];
  if (
    previous &&
    (body.revision < previous.revision ||
      (body.revision === previous.revision &&
        (JSON.stringify(move.ships) !== JSON.stringify(previous.ships) ||
          JSON.stringify(move.attacks) !== JSON.stringify(previous.attacks) ||
          move.family !==
            (previous.family || data.families?.[side] || "original") ||
          !sameTraits(move.traits, previous.traits || data.traits[side]))))
  ) {
    throw new RequestError(
      "A newer plan is already saved. Refresh before changing it.",
      409,
    );
  }
  return { ...move, revision: body.revision };
}

function resolveRound(data, now) {
  data.previousFleets = copy(data.fleets);
  data.families ||= { p: "original", e: "original" };
  const healthBefore = { ...data.health },
    homeDamage = { p: 0, e: 0 },
    departures = [];
  const deployments = {},
    attacks = {};
  for (const side of sides) {
    const move = data.moves[side];
    if (data.round === 1) {
      data.families[side] = move.family || data.families[side];
      data.traits[side] = [...(move.traits || data.traits[side])];
    }
    const family = data.families[side];
    deployments[side] = copy(move.ships);
    attacks[side] = copy(move.attacks);
    move.ships.forEach((row, fi) => {
      const removed = new Set();
      move.attacks[fi].forEach((count, ci) => {
        const candidates = data.fleets[side][fi]
          .filter((ship) => ship.ci === ci)
          .sort((a, b) => a.hp - b.hp || a.id.localeCompare(b.id));
        for (const ship of candidates.slice(0, count)) {
          removed.add(ship.id);
          const damage = getShip(ci, ship.family || family).cost,
            target = opponent(side);
          data.energy[side] -= damage;
          homeDamage[target] += damage;
          departures.push({ ...ship, side, fi, target, damage });
        }
      });
      data.fleets[side][fi] = data.fleets[side][fi].filter(
        (ship) => !removed.has(ship.id),
      );
      row.forEach((count, ci) => {
        data.energy[side] -= count * shipCost(ci, data.traits[side], family);
        const hp = shipHP(ci, data.traits[side], family);
        for (let i = 0; i < count; i++)
          data.fleets[side][fi].push({
            id: side + "-" + data.nextShipId++,
            ci,
            family,
            hp,
            max: hp,
          });
      });
    });
  }
  const seed = 1 + parseInt(entropy(3), 16),
    plan = copy(data.fleets),
    traits = copy(data.traits);
  const firstStrikeFields = [0, 1].map(
    (fi) => !data.engaged[fi] && !!plan.p[fi].length && !!plan.e[fi].length,
  );
  const fieldRounds = [0, 1].map((fi) =>
    !plan.p[fi].length || !plan.e[fi].length
      ? 0
      : data.engaged[fi]
        ? (data.engagementRounds?.[fi] || 1) + 1
        : 1,
  );
  const result = simulate(plan, seed, traits, {
    singleRound: data.rulesVersion === 3,
    firstStrikeFields,
    fieldRounds,
  });
  const frames = Math.max(result.frames, departures.length ? 60 : 0);
  const events = [
    ...departures.map((ship) => ({
      frame: 1,
      type: "planetary-strike",
      ...ship,
      ship: ship.id,
    })),
    ...(result.events || []),
  ];
  const start = now + 2500;
  const healthAfter = Object.fromEntries(
    sides.map((side) => [
      side,
      Math.max(0, healthBefore[side] - homeDamage[side]),
    ]),
  );
  data.battle = {
    round: data.round,
    plan,
    traits,
    families: { ...data.families },
    fieldRounds,
    seed,
    start,
    ...result,
    frames,
    events,
    firstStrikeFields,
    deployments,
    attacks,
    departures,
    homeDamage,
    healthBefore,
    healthAfter,
    end: start + Math.ceil((frames * 1000) / 60),
  };
  data.stage = "battle";
  data.deadline = data.battle.end;
  data.moves = { p: null, e: null };
}

function finishRound(data, now) {
  const battle = data.battle;
  data.fleets = copy(battle.survivors);
  data.health = { ...battle.healthAfter };
  data.revealed = copy(battle.traits);
  data.revealedFamilies = {
    ...(battle.families || { p: "original", e: "original" }),
  };
  data.engaged = [0, 1].map(
    (fi) => !!data.fleets.p[fi].length && !!data.fleets.e[fi].length,
  );
  data.engagementRounds = data.engaged.map((engaged, fi) =>
    engaged ? battle.fieldRounds?.[fi] || 1 : 0,
  );
  for (const side of sides) data.swapLimit[side] = traitSwapLimit(data, side);
  data.history.push({
    round: data.round,
    plan: battle.plan,
    deployments: battle.deployments,
    attacks: battle.attacks,
    departures: battle.departures,
    homeDamage: battle.homeDamage,
    healthBefore: battle.healthBefore,
    healthAfter: battle.healthAfter,
    traits: battle.traits,
    families: battle.families,
    fieldRounds: battle.fieldRounds,
    events: battle.events,
    frames: battle.frames,
    survivors: copy(data.fleets),
    control: { ...data.swapLimit },
  });
  if (!data.health.p || !data.health.e) {
    data.stage = "finished";
    data.deadline = now;
    data.win =
      !data.health.p && !data.health.e ? null : data.health.p ? "p" : "e";
  } else setPhase(data, data.rulesVersion >= 4 ? "attack" : "traits", now);
}

function beginBattle(data, now) {
  const seed = 1 + parseInt(entropy(3), 16);
  const plan = copy(data.fleets),
    traits = copy(data.traits);
  const result = simulate(plan, seed, traits);
  const start = now + 2500;
  data.battle = {
    round: data.round,
    plan,
    traits,
    seed,
    start,
    ...result,
    end: start + Math.ceil((result.frames * 1000) / 60),
  };
  data.stage = "battle";
  data.deadline = data.battle.end;
  data.moves = { p: null, e: null };
}

function createMatch(selections, now) {
  const traits = {},
    families = {},
    drafts = {};
  for (const side of sides) {
    const selection = selections[side];
    traits[side] = [...selection.traits];
    families[side] = selection.family;
    drafts[side] = { ...copy(selection), attacks: emptyOrder(), revision: 0 };
  }
  return {
    rulesVersion: 4,
    rules: { ...TURN_RULES },
    round: 1,
    stage: "deploy",
    fleets: emptyFleets(),
    previousFleets: emptyFleets(),
    traits,
    families,
    revealed: { p: null, e: null },
    revealedFamilies: { p: null, e: null },
    energy: { p: TURN_RULES.energyPerRound, e: TURN_RULES.energyPerRound },
    health: { p: TURN_RULES.planetHealth, e: TURN_RULES.planetHealth },
    swapLimit: { p: 0, e: 0 },
    moves: { p: null, e: null },
    deadline: now + MOVE_MS,
    drafts,
    nextShipId: 1,
    engaged: [false, false],
    engagementRounds: [0, 0],
    history: [],
  };
}

function computerMove(data) {
  if (data.stage === "traits") return { traits: [...data.traits.e] };
  if (data.rulesVersion >= 4 && data.stage === "attack") {
    const ships = emptyOrder();
    data.fleets.e.forEach((field, fi) => {
      // Keep one defender when possible, but send lone survivors too.
      for (const ship of field.slice(0, Math.max(1, field.length - 1)))
        ships[fi][ship.ci]++;
    });
    return { ships };
  }
  if (data.rulesVersion >= 3) {
    const ships = emptyOrder(),
      attacks = emptyOrder();
    const family = data.families?.e || "original";
    let energy = data.energy.e;
    for (let fi = 0; fi < 2; fi++) {
      if (data.rulesVersion >= 4 || data.fleets.p[fi].length) continue;
      let budget = Math.min(5, energy);
      for (let ci = 0; ci < 3; ci++) {
        const cost = getShip(ci, family).cost;
        const count = Math.min(
          shipCount(data.fleets.e[fi], ci),
          Math.floor(budget / cost),
        );
        attacks[fi][ci] = count;
        budget -= count * cost;
        energy -= count * cost;
      }
    }
    for (let fi = 0; fi < 2; fi++) {
      let budget = Math.ceil(energy / (2 - fi));
      let spaces =
        data.rules.shipLimit -
        data.fleets.e[fi].length +
        attacks[fi].reduce((sum, count) => sum + count, 0);
      for (let ci = 0; ci < 3; ci++) {
        const cost = shipCost(ci, data.traits.e, family);
        const count = Math.min(
          spaces,
          Math.floor(budget / cost),
          ci === 0 ? 1 : ci === 1 ? 2 : Infinity,
        );
        ships[fi][ci] = count;
        spaces -= count;
        budget -= count * cost;
        energy -= count * cost;
      }
    }
    return { ships, attacks, family, traits: [...data.traits.e], revision: 0 };
  }
  const ships = emptyOrder();
  const sharedDeployment = data.stage === "deploy" && data.rules.sharedEnergy;
  let shared = sharedDeployment ? data.energy.e : 5;
  for (let fi = 0; fi < 2; fi++) {
    let budget = sharedDeployment
      ? Math.ceil(shared / (2 - fi))
      : data.stage === "deploy"
        ? data.energy.e[fi]
        : data.rules.attackPerBattlefield
          ? 5
          : shared;
    let spaces =
      data.stage === "deploy" && data.rules.shipLimit
        ? Math.max(0, data.rules.shipLimit - data.fleets.e[fi].length)
        : Infinity;
    if (data.stage === "attack" && data.fleets.p[fi].length) continue;
    for (let ci = 0; ci < 3; ci++) {
      const cost =
        data.stage === "deploy" ? shipCost(ci, data.traits.e) : CLS[ci].cost;
      const available =
        data.stage === "deploy"
          ? ci === 0
            ? 1
            : ci === 1
              ? 2
              : Math.floor(budget / cost)
          : data.fleets.e[fi].filter((ship) => ship === ci).length;
      const count = Math.min(available, Math.floor(budget / cost), spaces);
      ships[fi][ci] = count;
      budget -= count * cost;
      spaces -= count;
      if (
        sharedDeployment ||
        (data.stage === "attack" && !data.rules.attackPerBattlefield)
      )
        shared -= count * cost;
    }
  }
  return { ships };
}

function resolveAttacks(data, now) {
  const log = data.history.at(-1);
  for (const side of sides) {
    const target = opponent(side);
    log.attacks[side] = copy(data.moves[side].ships);
    log.attacks[side].forEach((row, fi) => {
      const field = data.fleets[side][fi];
      const sent = new Set();
      row.forEach((count, ci) => {
        const selected = field.filter(ship => ship.ci === ci)
          .sort((a,b) => a.hp - b.hp || a.id.localeCompare(b.id)).slice(0, count);
        for (const ship of selected) {
          const damage = getShip(ci, ship.family || data.families[side]).cost;
          sent.add(ship.id);
          log.homeDamage[target] += damage;
          log.departures.push({ ...ship, side, fi, target, damage });
        }
      });
      data.fleets[side][fi] = field.filter(ship => !sent.has(ship.id));
    });
  }
  for (const side of sides) {
    data.health[side] = Math.max(0, data.health[side] - log.homeDamage[side]);
    data.swapLimit[side] = traitSwapLimit(data, side);
  }
  log.healthAfter = { ...data.health };
  log.control = { ...data.swapLimit };
  log.survivors = copy(data.fleets);
  if (data.health.p && data.health.e) return setPhase(data, "traits", now);
  data.stage = "finished";
  data.deadline = now;
  data.win = data.health.p ? "p" : data.health.e ? "e" : null;
}

function resolveMoves(data, now) {
  if (data.stage === "deploy") {
    if (data.rulesVersion >= 3) return resolveRound(data, now);
    data.previousFleets = copy(data.fleets);
    for (const side of sides)
      data.moves[side].ships.forEach((row, fi) => {
        row.forEach((count, ci) => {
          const cost = count * shipCost(ci, data.traits[side]);
          if (data.rules.sharedEnergy) data.energy[side] -= cost;
          else data.energy[side][fi] -= cost;
          data.fleets[side][fi].push(...Array(count).fill(ci));
        });
      });
    beginBattle(data, now);
    return;
  }
  if (data.stage === "attack") {
    if (data.rulesVersion >= 4) return resolveAttacks(data, now);
    for (const side of sides)
      data.moves[side].ships.forEach((row, fi) => {
        const remaining = [...row];
        data.fleets[side][fi] = data.fleets[side][fi].filter((ci) => {
          if (!remaining[ci]) return true;
          remaining[ci]--;
          return false;
        });
        data.health[opponent(side)] = Math.max(
          0,
          data.health[opponent(side)] -
            row.reduce((sum, count, ci) => sum + count * CLS[ci].cost, 0),
        );
      });
    if (!data.health.p || !data.health.e) {
      data.stage = "finished";
      data.deadline = now;
      data.win =
        !data.health.p && !data.health.e ? null : data.health.p ? "p" : "e";
      return;
    }
    for (const side of sides) data.swapLimit[side] = traitSwapLimit(data, side);
    setPhase(data, "traits", now);
    return;
  }
  for (const side of sides) {
    data.traits[side] = [...data.moves[side].traits];
    if (data.rulesVersion >= 3)
      for (const field of data.fleets[side])
        for (const ship of field) {
          const max = shipHP(
            ship.ci,
            data.traits[side],
            ship.family || data.families?.[side] || "original",
          );
          if (ship.max !== max) {
            ship.hp = Math.min(max, (ship.hp * max) / ship.max);
            ship.max = max;
          }
        }
    data.energy[side] = data.rules.sharedEnergy
      ? data.rules.energyPerRound
      : data.energy[side].map((energy) =>
          data.rules.carryEnergy ? energy + 10 : 10,
        );
  }
  data.round++;
  setPhase(data, "deploy", now);
}

function advance(data, cpu, now) {
  let changed = false;
  for (let step = 0; step < 6 && data.stage !== "finished"; step++) {
    if (data.stage === "battle") {
      if (now < data.battle.end) break;
      if (data.rulesVersion >= 3) finishRound(data, now);
      else {
        data.fleets = copy(data.battle.survivors);
        data.revealed = copy(data.battle.traits);
        setPhase(data, "attack", now);
      }
      changed = true;
      if (data.stage === "finished") break;
    }
    if (data.rulesVersion >= 4 && data.stage === "attack") {
      for (const side of sides)
        if (!data.moves[side] && !traitSwapLimit(data, side)) {
          data.moves[side] = { ships: emptyOrder() };
          changed = true;
        }
    }
    if (data.stage === "traits")
      for (const side of sides) {
        const limit = traitSwapLimit(data, side);
        if (data.swapLimit[side] !== limit) {
          data.swapLimit[side] = limit;
          changed = true;
        }
        if (
          data.moves[side]?.traits.filter(
            (id) => !data.traits[side].includes(id),
          ).length > limit
        ) {
          data.moves[side] = null;
          changed = true;
        }
        if (!data.swapLimit[side] && !data.moves[side]) {
          data.moves[side] = { traits: [...data.traits[side]] };
          changed = true;
        }
      }
    if (cpu && !data.moves.e) {
      data.moves.e = computerMove(data);
      changed = true;
    }
    if (now >= data.deadline + (data.rulesVersion >= 3 ? 0 : 2000))
      for (const side of sides) {
        if (!data.moves[side]) {
          data.moves[side] =
            data.stage === "traits"
              ? { traits: [...data.traits[side]] }
              : data.rulesVersion >= 3 && data.stage === "deploy"
                ? copy(
                    data.drafts[side] || {
                      ships: emptyOrder(),
                      attacks: emptyOrder(),
                      revision: 0,
                    },
                  )
                : { ships: emptyOrder() };
          changed = true;
        }
      }
    if (!data.moves.p || !data.moves.e) break;
    resolveMoves(data, now);
    changed = true;
  }
  return changed;
}

const playerName = (id, name) =>
  id === "cpu" ? "Computer" : name || displayName(id);
const selectGame = `SELECT g.*,a.username AS host,b.username AS guest FROM games g
 LEFT JOIN accounts a ON a.id=g.owner LEFT JOIN accounts b ON b.id=g.rival`;
const busy = `SELECT 1 FROM games WHERE (owner=? OR rival=?) AND phase IN ('open','private','live')
 AND (turn>? OR (phase='live' AND json_extract(data,'$.rulesVersion')>=2))`;

function summary(game, user) {
  const data = JSON.parse(game.data),
    mine = game.owner === user ? "p" : "e",
    now = Date.now();
  const names = {
    p: playerName(game.owner, game.host),
    e: game.rival ? playerName(game.rival, game.guest) : null,
  };
  const common = { id: game.id, mine, names, now, version: game.version };
  if (!(data.rulesVersion >= 2)) {
    const done = game.phase === "ended" || game.turn <= now;
    if (done)
      return {
        ...common,
        phase: "ended",
        time: game.turn,
        result: !game.winner
          ? "Draw"
          : game.winner === user
            ? "Victory"
            : "Defeat",
        detail: data.forfeit
          ? game.winner === user
            ? "Opponent forfeited"
            : "You forfeited"
          : data.rounds + " rounds · " + data.left[mine] + " ships left",
      };
    if (!game.rival) return { ...common, phase: game.phase, code: game.code };
    return {
      ...common,
      phase: "live",
      start: data.start,
      plan: data.plan,
      seed: data.seed,
    };
  }
  if (!game.rival)
    return {
      ...common,
      rulesVersion: data.rulesVersion,
      phase: game.phase,
      code: game.code,
      traits: { [mine]: data.startingTraits },
      families: { [mine]: data.startingFamily || "original" },
      rules: data.rules,
    };
  const revealed =
    data.battle && now >= data.battle.start
      ? data.battle.traits
      : data.revealed;
  const initial =
    data.rulesVersion >= 3 && data.round === 1 && data.stage === "deploy"
      ? data.moves[mine] || data.drafts[mine]
      : null;
  const traits = {
    ...revealed,
    [mine]:
      data.stage === "traits" && data.moves[mine]
        ? data.moves[mine].traits
        : initial?.traits || data.traits[mine],
  };
  const revealedFamilies =
    data.battle && now >= data.battle.start
      ? data.battle.families || { p: "original", e: "original" }
      : data.revealedFamilies || { p: null, e: null };
  const families = {
    ...revealedFamilies,
    [mine]: initial?.family || data.families?.[mine] || "original",
  };
  const fleets = copy(data.fleets);
  if (data.stage === "battle" && now < data.battle.start) {
    fleets[opponent(mine)] = copy(data.previousFleets[opponent(mine)]);
  }
  if (
    data.rulesVersion >= 3 &&
    !(data.stage === "battle" && now >= data.battle.start)
  ) {
    const previous =
      data.history.at(-1)?.survivors[opponent(mine)].flat() || [];
    const publicShips = new Map(previous.map((ship) => [ship.id, ship]));
    for (const field of fleets[opponent(mine)])
      for (const ship of field) {
        const known = publicShips.get(ship.id);
        const max =
          known?.max ??
          shipHP(
            ship.ci,
            traits[opponent(mine)] || [],
            ship.family || families[opponent(mine)] || "original",
          );
        ship.hp = known?.hp ?? (ship.hp * max) / ship.max;
        ship.max = max;
      }
  }
  const view = {
    ...common,
    rulesVersion: data.rulesVersion,
    phase: game.phase,
    round: data.round,
    stage: data.stage,
    deadline: data.deadline,
    fleets,
    traits,
    families,
    energy: data.energy[mine],
    health: data.health,
    rules: data.rules,
    swapLimit: data.swapLimit[mine],
    submitted: { p: !!data.moves.p, e: !!data.moves.e },
  };
  if (data.rulesVersion >= 3) {
    view.draft =
      data.stage === "deploy"
        ? copy(data.moves[mine] || data.drafts[mine])
        : null;
    view.roundLog = data.history;
  }
  if (data.battle && now >= data.battle.start) {
    const { round, plan, traits, seed, start, end } = data.battle;
    view.battle = { round, plan, traits, seed, start, end };
    if (data.rulesVersion >= 3) {
      const {
        events,
        frames,
        firstStrikeFields,
        deployments,
        attacks,
        departures,
        homeDamage,
        healthBefore,
        healthAfter,
        fieldRounds,
      } = data.battle;
      Object.assign(view.battle, {
        events,
        frames,
        firstStrikeFields,
        deployments,
        attacks,
        departures,
        homeDamage,
        healthBefore,
        healthAfter,
        families: data.battle.families || { p: "original", e: "original" },
        fieldRounds: fieldRounds || [1, 1],
      });
    }
  }
  if (game.phase === "ended")
    Object.assign(view, {
      time: game.turn,
      result: !game.winner
        ? "Draw"
        : game.winner === user
          ? "Victory"
          : "Defeat",
      detail: data.forfeit
        ? game.winner === user
          ? "Opponent forfeited"
          : "You forfeited"
        : "Turn " +
          data.round +
          " · " +
          data.health[mine] +
          " planet HP remaining",
    });
  return view;
}

async function saveGame(db, game, data, now) {
  const ended = data.stage === "finished";
  const phase = ended ? "ended" : game.phase;
  const winner = ended
    ? data.win === "p"
      ? game.owner
      : data.win === "e"
        ? game.rival
        : null
    : game.winner;
  const turn = ended ? now : data.deadline;
  const encoded = JSON.stringify(data);
  const saved = await db
    .prepare(
      "UPDATE games SET data=?,phase=?,turn=?,winner=?,version=version+1 WHERE id=? AND version=? RETURNING version",
    )
    .bind(encoded, phase, turn, winner, game.id, game.version)
    .first();
  if (!saved) return false;
  Object.assign(game, {
    data: encoded,
    phase,
    turn,
    winner,
    version: saved.version,
  });
  return true;
}

async function currentGame(db, id, user) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const game = await db
      .prepare(
        selectGame +
          " WHERE g.id=? AND (g.owner=? OR g.rival=?) AND g.phase IN ('open','private','live','ended')",
      )
      .bind(id, user, user)
      .first();
    if (!game || (!game.rival && game.turn <= Date.now()))
      throw new RequestError("Room expired or closed.", 404);
    const data = JSON.parse(game.data),
      now = Date.now();
    if (
      !(data.rulesVersion >= 2) ||
      game.phase !== "live" ||
      !advance(data, game.rival === "cpu", now)
    )
      return game;
    if (await saveGame(db, game, data, now)) return game;
  }
  throw new RequestError("The match changed. Try again.", 409);
}

async function matches(db, user, path, method, body) {
  const now = Date.now();
  if (method === "GET" && path === "/api/rooms") {
    let active = await db
      .prepare(
        selectGame +
          ` WHERE (g.owner=? OR g.rival=?)
      AND g.phase IN ('open','private','live') AND (g.turn>? OR (g.phase='live' AND json_extract(g.data,'$.rulesVersion')>=2)) LIMIT 1`,
      )
      .bind(user, user, now)
      .first();
    if (active) active = await currentGame(db, active.id, user);
    const rows = await db
      .prepare(
        selectGame +
          " WHERE g.phase='open' AND g.turn>? AND g.owner<>? AND json_extract(g.data,'$.rulesVersion')=4 ORDER BY g.id DESC LIMIT 30",
      )
      .bind(now, user)
      .all();
    return json({
      active: active && active.phase !== "ended" ? summary(active, user) : null,
      rooms: rows.results.map((game) => ({
        id: game.id,
        name: playerName(game.owner, game.host),
      })),
      rules: TURN_RULES,
    });
  }
  if (method === "GET" && path === "/api/log") {
    const rows = await db
      .prepare(
        selectGame +
          ` WHERE (g.owner=? OR g.rival=?) AND
      (g.phase='ended' OR (g.phase='live' AND g.turn<=? AND json_extract(g.data,'$.rulesVersion') IS NULL))
      ORDER BY g.turn DESC LIMIT 100`,
      )
      .bind(user, user, now)
      .all();
    return json(rows.results.map((game) => summary(game, user)));
  }
  if (method === "POST" && path === "/api/rooms") {
    const selection = startingSelection(body),
      mode = body.mode;
    if (!["open", "private", "solo", "join"].includes(mode))
      throw new RequestError("Choose a mode.");
    let row;
    if (mode === "join") {
      const code = String(body.code || "")
        .trim()
        .toUpperCase();
      const room = await db
        .prepare(
          "SELECT * FROM games WHERE ((phase='open' AND id=?) OR (phase='private' AND code=?)) AND owner<>? AND turn>?",
        )
        .bind(Number(body.id) || 0, code, user, now)
        .first();
      if (!room)
        throw new RequestError(
          "Room unavailable. Check the code or choose another room.",
        );
      const waiting = JSON.parse(room.data);
      if (waiting.rulesVersion !== 4)
        throw new RequestError(
          "This room uses an older game version. Create a new room.",
        );
      const data = createMatch(
        {
          p: startingSelection({
            family: waiting.startingFamily,
            traits: waiting.startingTraits,
            ships: waiting.startingShips,
          }),
          e: selection,
        },
        now,
      );
      row = await db
        .prepare(
          `UPDATE games SET rival=?,phase='live',turn=?,winner=NULL,data=?,version=version+1
        WHERE id=? AND rival IS NULL AND turn>? AND version=? AND NOT EXISTS (${busy}) RETURNING id`,
        )
        .bind(
          user,
          data.deadline,
          JSON.stringify(data),
          room.id,
          now,
          room.version,
          user,
          user,
          now,
        )
        .first();
    } else {
      const solo = mode === "solo";
      const data = solo
        ? createMatch(
            {
              p: selection,
              e: startingSelection({
                traits: ["reinforced-hulls", "targeting-computers"],
              }),
            },
            now,
          )
        : {
            rulesVersion: 4,
            rules: { ...TURN_RULES },
            startingTraits: selection.traits,
            startingFamily: selection.family,
            startingShips: selection.ships,
          };
      if (solo) advance(data, true, now);
      row = await db
        .prepare(
          `INSERT INTO games(owner,rival,phase,turn,code,data,winner)
        SELECT ?,?,?,?,?,?,NULL WHERE NOT EXISTS (${busy}) RETURNING id`,
        )
        .bind(
          user,
          solo ? "cpu" : null,
          solo ? "live" : mode,
          data.deadline || now + 600000,
          entropy(4).toUpperCase(),
          JSON.stringify(data),
          user,
          user,
          now,
        )
        .first();
    }
    if (!row)
      throw new RequestError(
        "Room taken or match already active. Check the lobby.",
        409,
      );
    return json(row);
  }
  const match = path.match(/^\/api\/rooms\/(\d+)$/);
  if (!match) throw new RequestError("Page not found.", 404);
  const id = Number(match[1]);
  let game = await currentGame(db, id, user);
  if (method === "GET") return json(summary(game, user));
  if (method !== "POST") throw new RequestError("Method not allowed.", 405);
  if (["leave", "cancel"].includes(body.action)) {
    if (body.action === "cancel" && game.rival)
      throw new RequestError("This match has already started.", 409);
    if (game.phase === "ended") return json({ left: false });
    const data = JSON.parse(game.data);
    data.forfeit = true;
    const left = await db
      .prepare(
        `UPDATE games SET phase=?,turn=?,winner=?,data=?,version=version+1
      WHERE id=? AND version=? RETURNING id`,
      )
      .bind(
        game.rival ? "ended" : "cancelled",
        now,
        game.rival ? (game.owner === user ? game.rival : game.owner) : null,
        JSON.stringify(data),
        id,
        game.version,
      )
      .first();
    if (!left) throw new RequestError("The match changed. Try again.", 409);
    return json({ left: true });
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const data = JSON.parse(game.data);
    if (game.phase !== "live" || !(data.rulesVersion >= 2))
      throw new RequestError("This match does not accept turn orders.", 409);
    const side = game.owner === user ? "p" : "e";
    const draft = body.action === "draft";
    if (draft && data.rulesVersion < 3)
      throw new RequestError(
        "Draft orders are not supported by this older match.",
      );
    const move = validateMove(data, side, body);
    if (data.rulesVersion >= 3 && data.stage === "deploy") {
      data.drafts[side] = revisedPlan(data, side, body, move);
      if (!draft) data.moves[side] = copy(data.drafts[side]);
    } else data.moves[side] = move;
    advance(data, game.rival === "cpu", Date.now());
    if (await saveGame(db, game, data, Date.now()))
      return json(summary(game, user));
    game = await currentGame(db, id, user);
  }
  throw new RequestError("The match changed. Try again.", 409);
}

async function serve(request, db, clientAddress) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (method === "GET" && owns(ASSETS, path)) {
    const [type, body, binary] = ASSETS[path];
    return new Response(
      binary ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : body,
      {
        headers: {
          "Content-Type": type,
          "Cache-Control": /\.[0-9a-f]{12}\.js$/.test(path)
            ? "public, max-age=31536000, immutable"
            : "public, max-age=0, must-revalidate",
        },
      },
    );
  }
  if (path === "/") return page(PAGES.guest);
  if (path === "/sortie") return Response.redirect(new URL("/", url));
  const account = await accountSession(request, db);
  const user = account?.id;
  if (path === "/lobby") return page(user ? PAGES.lobby : PAGES.signin);
  if (path === "/battle-log")
    return page(
      user
        ? PAGES.log.replace("PILOT_KEY", encodeURIComponent(user))
        : PAGES.signin,
    );
  const gamePage = path.match(/^\/games\/(\d+)$/);
  if (path === "/games/match") return Response.redirect(new URL("/lobby", url));
  if (gamePage) {
    if (!user) return Response.redirect(new URL("/lobby", url));
    return page(PAGES.game);
  }
  if (!path.startsWith("/api/")) return json({ error: "Page not found." }, 404);
  let body;
  if (method === "POST") {
    if (
      request.headers.get("X-Planet-War") !== "1" ||
      request.headers.get("Origin") !== url.origin ||
      !request.headers.get("Content-Type")?.startsWith("application/json")
    ) {
      throw new RequestError("Send a JSON request from Planet War.", 403);
    }
    const source = await request.text();
    if (source.length > 32768)
      throw new RequestError("Request is too large.", 413);
    try {
      body = JSON.parse(source);
    } catch {
      throw new RequestError("Expected JSON.");
    }
    if (!body || Array.isArray(body) || typeof body !== "object")
      throw new RequestError("Expected a JSON object.");
  }
  if (method === "POST" && path === "/api/signup")
    return authenticate(db, body, true, clientAddress);
  if (method === "POST" && path === "/api/login")
    return authenticate(db, body, false, clientAddress);
  if (method === "POST" && path === "/api/logout")
    return endSession(request, db);
  if (!user) throw new RequestError("Sign in to continue.", 401);
  if (path === "/api/presets" || path.startsWith("/api/presets/"))
    return savedPresets(db, user, path, method, body);
  return matches(db, user, path, method, body);
}

export async function handleRequest(request, db, clientAddress) {
  try {
    return await serve(request, db, clientAddress);
  } catch (error) {
    if (error instanceof RequestError)
      return json({ error: error.message }, error.status);
    console.error(error.message);
    return json(
      { error: "Could not complete that request. Try again shortly." },
      500,
    );
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, env.DB, request.headers.get("CF-Connecting-IP") || "unknown");
  }
};
