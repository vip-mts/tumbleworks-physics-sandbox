// Tumbleworks — random.js
// A tiny seeded random number generator (mulberry32) so the game, its clouds and
// its screenshot scenes are exactly reproducible from a seed. The simulation never
// touches Math.random; only the audio module may, and it does not affect the picture.

/** Returns a function that yields deterministic pseudo-random numbers in [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one element of an array. */
export function pick(random, array) {
  return array[Math.floor(random() * array.length) % array.length];
}
