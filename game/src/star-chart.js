// Galaxy generation: 72 systems in 8 serpentine sectors, neighbour links,
// world kinds, names, sites worth reaching and relic placement — all drawn
// from the expedition seed, so a seed is a galaxy.
import { CHART_COLUMNS, RELIC_COUNT, SECTOR_COUNT, SECTOR_HEIGHT, SECTOR_WIDTH, SITE_KIND_COUNT, STAR_SYSTEM_COUNT, SYSTEM_MIN_SEPARATION, SYSTEMS_PER_SECTOR, WORLD_KIND_COUNT, WORLD_NAME_COUNT } from './config.js';
import { NAME_ENDINGS, generateWorldName, kindTypeIndex, typeWeightForSector, worldKindArtSeed } from './world-kinds.js';

export const SITE_KINDS = [
  { id: 'observatory', name: 'Observatory', fn: 'bank', effect: 'Banks points, refills starlight, repairs hull.' },
  { id: 'cache', name: 'Starlight Cache', fn: 'refuel', effect: '+700 starlight.' },
  { id: 'garden-anchor', name: 'Garden Anchor', fn: 'refuel', effect: '+350 starlight.' },
  { id: 'derelict-hulk', name: 'Derelict Hulk', fn: 'gamble', effect: 'Salvage gamble: rich points or hull damage.' },
  { id: 'pilgrim-shrine', name: 'Pilgrim Shrine', fn: 'repair', effect: '+30 hull.' },
  { id: 'wreck-field', name: 'Wreck Field', fn: 'gamble', effect: 'Pick the wrecks: points, risk of damage.' },
  { id: 'signal-buoy', name: 'Signal Buoy', fn: 'info', effect: 'Reveals the nearest unrevealed system.' },
  { id: 'comet-rendezvous', name: 'Comet Rendezvous', fn: 'gamble', effect: 'Ride the tail: big points, starlight scorched.' },
  { id: 'rogue-moon', name: 'Rogue Moon', fn: 'info', effect: 'Reveals every hazard in this sector.' },
  { id: 'ancient-gate', name: 'Ancient Gate', fn: 'info', effect: 'Reveals three unrevealed systems.' },
];
const D2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; };

export function siteKindById(siteKindId) { return SITE_KINDS.find((site) => site.id === siteKindId) || null; }

export function sectorGridPosition(sectorIndex) {
  const row = Math.floor(sectorIndex / CHART_COLUMNS), along = sectorIndex % CHART_COLUMNS;
  return { col: row % 2 === 0 ? along : CHART_COLUMNS - 1 - along, row };
}

export function sectorRect(sectorIndex) {
  const { col, row } = sectorGridPosition(sectorIndex);
  return { x0: col * SECTOR_WIDTH, y0: row * SECTOR_HEIGHT, x1: (col + 1) * SECTOR_WIDTH, y1: (row + 1) * SECTOR_HEIGHT };
}

export function sectorName(sectorIndex) {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const epithets = ['Home Reach', 'Low Verge', 'Lantern Deep', 'Far Meridian', 'Ember Crossing', 'Stillwater', 'High Hollow', 'Last Light'];
  return 'Sector ' + numerals[sectorIndex] + ' · ' + epithets[sectorIndex];
}

export function placeSystemsInSector(sectorIndex, random) {
  const rect = sectorRect(sectorIndex);
  const cellW = (SECTOR_WIDTH - 340) / 3, cellH = (SECTOR_HEIGHT - 300) / 3, placed = [];
  const minSq = SYSTEM_MIN_SEPARATION * SYSTEM_MIN_SEPARATION;
  for (let slot = 0; slot < SYSTEMS_PER_SECTOR; slot++) {
    const baseX = rect.x0 + 170 + (slot % 3) * cellW + cellW / 2;
    const baseY = rect.y0 + 150 + Math.floor(slot / 3) * cellH + cellH / 2;
    let chosen = { x: baseX, y: baseY };
    for (let attempt = 0; attempt < 40; attempt++) {
      const candidate = { x: baseX + random.range(-72, 72), y: baseY + random.range(-62, 62) };
      if (placed.every((other) => D2(other, candidate) >= minSq)) { chosen = candidate; break; }
    }
    placed.push(chosen);
  }
  return placed;
}

function linkNeighbours(systems) {
  for (const system of systems) {
    system.neighbours = systems.filter((other) => other.id !== system.id)
      .map((other) => ({ id: other.id, dist: distanceBetween(system, other) }))
      .sort((a, b) => a.dist - b.dist || a.id - b.id)
      .slice(0, 3).map((entry) => entry.id);
  }
  for (const system of systems) {
    for (const neighbourId of system.neighbours.slice()) {
      const neighbour = systems[neighbourId];
      if (!neighbour.neighbours.includes(system.id)) neighbour.neighbours.push(system.id);
    }
  }
  let guard = 0;
  while (!chartIsConnected(systems) && guard < 40) {
    guard++;
    const reached = reachableFrom(systems, 0);
    let best = null;
    for (const inside of systems) {
      if (!reached.has(inside.id)) continue;
      for (const outside of systems) {
        if (reached.has(outside.id)) continue;
        const dist = distanceBetween(inside, outside);
        if (!best || dist < best.dist) best = { a: inside.id, b: outside.id, dist };
      }
    }
    if (!best) break;
    systems[best.a].neighbours.push(best.b);
    systems[best.b].neighbours.push(best.a);
  }
  for (const system of systems) system.neighbours = Array.from(new Set(system.neighbours)).sort((a, b) => a - b);
}

function reachableFrom(systems, startId) {
  const reached = new Set([startId]), queue = [startId];
  while (queue.length > 0) {
    for (const nextId of systems[queue.pop()].neighbours) {
      if (!reached.has(nextId)) { reached.add(nextId); queue.push(nextId); }
    }
  }
  return reached;
}

export function chartIsConnected(systems) { return reachableFrom(systems, 0).size === systems.length; }

export function distanceBetween(a, b) { return Math.sqrt(D2(a, b)); }

function weightedPick(items, random) {
  let total = 0;
  for (const item of items) total += item.weight;
  let roll = random.next() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= items[i].weight;
    if (roll <= 0) return i;
  }
  return items.length - 1;
}

function assignKinds(systems, random) {
  const usedKinds = new Set();
  for (const system of systems) {
    const candidates = [];
    for (let kindId = 0; kindId < WORLD_KIND_COUNT; kindId++) {
      let weight = typeWeightForSector(kindTypeIndex(kindId), system.sector);
      if (!usedKinds.has(kindId)) weight *= 3.2;
      candidates.push({ kindId, weight });
    }
    system.kindId = candidates[weightedPick(candidates, random)].kindId;
    usedKinds.add(system.kindId);
  }
}

function assignNames(systems, random) {
  const combos = [];
  for (let combo = 0; combo < WORLD_NAME_COUNT; combo++) combos.push(combo);
  const shuffled = random.shuffle(combos);
  systems.forEach((system, index) => {
    const combo = shuffled[index];
    system.name = generateWorldName(Math.floor(combo / NAME_ENDINGS.length), combo % NAME_ENDINGS.length);
  });
}

function assignSites(systems, random) {
  const bySector = [];
  for (let sector = 0; sector < SECTOR_COUNT; sector++) bySector.push(systems.filter((system) => system.sector === sector));
  const claimSite = (sectorSystems, siteKindId) => {
    const free = sectorSystems.filter((system) => !system.siteKindId);
    if (free.length === 0) return null;
    const target = free[random.int(0, free.length - 1)];
    target.siteKindId = siteKindId;
    return target;
  };
  const extras = ['derelict-hulk', 'pilgrim-shrine', 'wreck-field', 'signal-buoy', 'comet-rendezvous', 'rogue-moon', 'ancient-gate'];
  for (let sector = 0; sector < SECTOR_COUNT; sector++) {
    const sectorSystems = bySector[sector];
    if (sector % 2 === 0) claimSite(sectorSystems, 'observatory');
    claimSite(sectorSystems, 'cache');
    if (random.next() < 0.55) claimSite(sectorSystems, 'cache');
    claimSite(sectorSystems, 'garden-anchor');
    const extraCount = random.int(2, 3);
    for (let i = 0; i < extraCount; i++) claimSite(sectorSystems, extras[random.int(0, extras.length - 1)]);
  }
  const centre = { x: SECTOR_WIDTH / 2, y: SECTOR_HEIGHT / 2 };
  const home = bySector[0].slice().sort((a, b) => distanceBetween(a, centre) - distanceBetween(b, centre))[0];
  home.siteKindId = 'observatory';
  return home;
}

function assignRelics(systems, random) {
  const pool = systems.map((system) => ({ system, weight: 1 + system.sector * 0.85 + random.next() * 0.6 }));
  const chosen = [];
  while (chosen.length < RELIC_COUNT && pool.length > 0) {
    chosen.push(pool.splice(weightedPick(pool, random), 1)[0].system);
  }
  const relicIds = [];
  for (let relicId = 0; relicId < RELIC_COUNT; relicId++) relicIds.push(relicId);
  const shuffledRelics = random.shuffle(relicIds);
  chosen.forEach((system, index) => { system.relicId = shuffledRelics[index]; });
}

export function generateStarChart(seed, random) {
  const systems = [];
  for (let sector = 0; sector < SECTOR_COUNT; sector++) {
    placeSystemsInSector(sector, random.fork('sector-' + sector)).forEach((position, slot) => {
      const id = sector * SYSTEMS_PER_SECTOR + slot;
      systems.push({
        id, sector, x: position.x, y: position.y, name: '', kindId: 0, siteKindId: null,
        siteUsed: false, relicId: null, relicTaken: false, revealed: false, charted: false,
        neighbours: [], artSeed: worldKindArtSeed(0, id),
      });
    });
  }
  assignNames(systems, random.fork('names'));
  assignKinds(systems, random.fork('kinds'));
  for (const system of systems) system.artSeed = worldKindArtSeed(system.kindId, system.id);
  linkNeighbours(systems);
  const home = assignSites(systems, random.fork('sites'));
  assignRelics(systems, random.fork('relics'));
  home.revealed = true;
  return {
    seed, systems, homeSystemId: home.id,
    sectors: Array.from({ length: SECTOR_COUNT }, (_, index) => ({ index, rect: sectorRect(index), name: sectorName(index) })),
    systemCount: STAR_SYSTEM_COUNT, siteKindCount: SITE_KIND_COUNT,
  };
}

export function sectorOfPoint(x, y) {
  const col = Math.max(0, Math.min(CHART_COLUMNS - 1, Math.floor(x / SECTOR_WIDTH)));
  const row = Math.max(0, Math.min(1, Math.floor(y / SECTOR_HEIGHT)));
  return row * CHART_COLUMNS + (row % 2 === 0 ? col : CHART_COLUMNS - 1 - col);
}

export function chartedInSector(chart, sectorIndex) {
  return chart.systems.filter((system) => system.sector === sectorIndex && system.charted).length;
}

export function nearestSystem(chart, x, y, filter) {
  let best = null, bestDist = Infinity;
  for (const system of chart.systems) {
    if (filter && !filter(system)) continue;
    const dist = Math.hypot(system.x - x, system.y - y);
    if (dist < bestDist) { best = system; bestDist = dist; }
  }
  return best;
}
