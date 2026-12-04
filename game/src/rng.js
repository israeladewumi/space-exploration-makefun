// Seeded randomness: one mulberry32 generator drives the whole expedition,
// so the same seed always grows the same galaxy and the same staged shots.
// Sub-streams are derived from the expedition seed plus a stream tag.
export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }
  function range(min, max) {
    return min + next() * (max - min);
  }
  function pick(items) {
    return items[Math.floor(next() * items.length)];
  }
  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const held = copy[i];
      copy[i] = copy[j];
      copy[j] = held;
    }
    return copy;
  }
  function fork(tag) {
    return createSeededRandom(deriveSeed(seed, tag));
  }
  return { next, int, range, pick, shuffle, fork };
}

export function pickFrom(random, items) {
  return items[Math.floor(random.next() * items.length)];
}

export function randomIntBetween(random, min, max) {
  return min + Math.floor(random.next() * (max - min + 1));
}

export function shuffleWithSeed(seed, items) {
  return createSeededRandom(seed).shuffle(items);
}

export function deriveSeed(seed, tag) {
  let hash = (seed >>> 0) ^ 0x9e3779b9;
  const text = String(tag);
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x85ebca6b);
    hash ^= hash >>> 13;
  }
  return hash >>> 0;
}

export function weightedPick(random, items, weightOf) {
  let total = 0;
  for (const item of items) total += weightOf(item);
  let roll = random.next() * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}
