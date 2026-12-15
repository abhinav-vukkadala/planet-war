/* Planet War: helpers
   Small shared helpers: element lookup, angles, color parsing, the seeded random generator and timers. */

const $ = (id) => document.getElementById(id);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TAU = Math.PI * 2,
  wrap = (a) => (((a % TAU) + TAU + Math.PI) % TAU) - Math.PI;
function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Resolve orders on simulation frames so both pilots see the same projectile impacts.
const later = (fn, ms) =>
  timers.push({ fn, due: tick + Math.max(1, Math.round(ms * 0.06)) });
