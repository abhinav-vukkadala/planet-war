/* Planet War: settings
   Every number you will want to tweak: canvas size, battlefields, fleets, orbits, ship stats, colors. */

// Canvas size in game pixels. The CSS scales it up with hard pixels.
const W = 480,
  H = 270;

// Planet sheet: the 6 colors in planet.png, and the two recolor palettes (same order).
const SRC = [
  [61, 41, 54],
  [82, 51, 63],
  [143, 77, 87],
  [255, 137, 51],
  [230, 69, 57],
  [173, 47, 69],
];
const PAL = {
  enemy: ["#1f2a44", "#2b3a5c", "#4f6fa0", "#a8f0ff", "#5fb3d9", "#3d5a8a"],
  field: ["#24242c", "#363640", "#6e6e78", "#c9c9d1", "#9a9aa3", "#55555f"],
};

// Ship hull shades (dark to light) and glow colors per team: p = player, e = enemy.
const HULL = {
  p: ["#14131f", "#232236", "#34334f", "#4a4970", "#6a69a3"],
  e: ["#1a1218", "#2e1f2a", "#46303f", "#634357", "#86607a"],
};
const GLOW = { p: ["#3fe0d0", "#1d6e69"], e: ["#ff5a3c", "#7a2a1e"] };

// Ship classes. L/H = hull size in pixels used by the sprite generator, hp and dmg = battle stats.
const CLS = [
  { name: "Cruiser", L: 30, H: 12, hp: 103, dmg: 50, cost: 5 },
  { name: "Frigate", L: 22, H: 9, hp: 51, dmg: 20, cost: 2 },
  { name: "Fighter", L: 13, H: 6, hp: 30, dmg: 10, cost: 1 },
];
for (const ship of CLS)
  ship.attackText = "One random enemy; excess damage carries to another enemy.";
const FAMILIES = {
  original: { name: "Original", ships: CLS },
  delta: {
    name: "Delta",
    ships: [
      {
        name: "Delta Warship",
        L: 32,
        H: 15,
        hp: 148,
        dmg: 25,
        cost: 5,
        attackText: "25 damage to a target and 25 to the ship behind it.",
      },
      {
        name: "Delta Cruiser",
        L: 23,
        H: 12,
        hp: 52,
        dmg: 4.8,
        cost: 2,
        attackText:
          "Four 4.8-damage hits split between the two weakest enemies.",
      },
      {
        name: "Delta Fighter",
        L: 14,
        H: 8,
        hp: 22,
        dmg: 3.5,
        cost: 1,
        attackText: "Four 3.5-damage hits on one enemy. Each hit can miss.",
      },
    ],
  },
  halo: {
    name: "Halo",
    ships: [
      {
        name: "Halo",
        L: 29,
        H: 23,
        hp: 153,
        dmg: 12,
        cost: 5,
        attackText:
          "12 damage to up to four different enemies, before the Halo ramp.",
      },
      {
        name: "Broken Halo",
        L: 23,
        H: 18,
        hp: 62,
        dmg: 7,
        cost: 2,
        attackText:
          "7 damage to up to three different enemies, before the Halo ramp.",
      },
      {
        name: "Shard",
        L: 15,
        H: 11,
        hp: 39,
        dmg: 4.3,
        cost: 1,
        attackText:
          "4.3 damage to a target and half to each neighbor, before the Halo ramp.",
      },
    ],
  },
};
const getShip = (ci, family = "original") =>
  (FAMILIES[family] || FAMILIES.original).ships[ci];

const TRAITS = {
  "reinforced-hulls": {
    name: "Reinforced Hulls",
    description: "All ships have 15% more HP.",
  },
  "evasive-pilots": {
    name: "Evasive Pilots",
    description:
      "Enemy shots miss 35% of the time. Cancels Targeting Computers.",
  },
  "targeting-computers": {
    name: "Targeting Computers",
    description: "Your shots miss 15% of the time. Cancels Evasive Pilots.",
  },
  "first-strike": {
    name: "First Strike",
    description:
      "Fire first when a new battle begins. Destroyed enemies cannot fire back. Cancels if both fleets have it.",
  },
  "spotter": {
    name: "Spotter",
    family: "delta",
    description: "Delta fighters fly as an escort, and the warship calls out targets for them.",
  },
  "kill-charge": {
    name: "Kill Charge",
    family: "halo",
    description: "Halo cores feed on destruction, charging faster with every enemy ship that falls.",
  },
  "lean-frames": {
    name: "Lean Frames",
    family: "original",
    description:
      "Original Cruisers cost 4 energy to deploy. Each still deals 5 planet damage.",
  },
};
const traitAllowed = (id, family) =>
  !TRAITS[id].family || TRAITS[id].family === family;
const shipCost = (ci, traits = [], family = "original") =>
  family === "original" && ci === 0 && traits.includes("lean-frames")
    ? 4
    : getShip(ci, family).cost;
const shipClass = (ship) => (typeof ship === "number" ? ship : ship.ci);
const shipHP = (ci, traits = [], family = "original") =>
  traits.includes("reinforced-hulls")
    ? (getShip(ci, family).hp * 115) / 100
    : getShip(ci, family).hp;
const missChance = (attacker = [], defender = []) =>
  (25 +
    (defender.includes("evasive-pilots") ? 10 : 0) -
    (attacker.includes("targeting-computers") ? 10 : 0)) /
  100;

// Battlefield positions, fleets (0 = cruiser, 1 = frigate, 2 = fighter, one list per battlefield),

// and when each class fires within a round (ms).
const FIELDS = [
  { x: 240, y: 74, name: "Alpha" },
  { x: 240, y: 196, name: "Beta" },
];

const ORBIT = {
  p: { rx: 58, ry: 17, v: 0.0065 },
  e: { rx: 74, ry: 27, v: -0.005 },
};

const FIRE_AT = { 2: 0, 1: 300, 0: 160 };

const NAMES = ["Cruiser", "Frigate", "Fighter"];
