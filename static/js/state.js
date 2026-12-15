/* Planet War: battle state
   Everything that changes while a battle plays. Reset by reset() in battle.js. */

let ships,
  shots = [],
  smoke = [],
  booms,
  debris,
  tick = 0,
  state,
  owner,
  round,
  R,
  seed = 1,
  shake = 0,
  timers = [];
const PLAN = { p: [[], []], e: [[], []] };
const EQUIPPED = { p: [], e: [] };
const FAMILY_BY_SIDE = { p: "original", e: "original" };
let SINGLE_ROUND = false,
  FIRST_STRIKE_FIELDS = [true, true],
  REPLAY = null,
  REPLAY_FRAMES = 0,
  battleEvents = [];
let FIELD_ROUNDS = [1, 1];
