// A small seeded random number generator (mulberry32): the same seed gives the
// same mountain, the same quest and the same clue, which is what makes runs and
// screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one element of `items` using `random`. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** An integer from 0 to n-1 using `random`. */
export function int(random, n) {
  return Math.floor(random() * n);
}
