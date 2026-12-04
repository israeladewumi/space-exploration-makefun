// Galaxy generation: 72 systems in 8 serpentine sectors, their neighbour
// links, world kinds, names, sites worth reaching and relic placement.
// Everything is drawn from the expedition seed, so a seed is a galaxy.
import {
  CHART_COLUMNS,
  RELIC_COUNT,
  SECTOR_COUNT,
  SECTOR_HEIGHT,
  SECTOR_WIDTH,
  SITE_KIND_COUNT,
  STAR_SYSTEM_COUNT,
  SYSTEM_MIN_SEPARATION,
  SYSTEMS_PER_SECTOR,
  WORLD_KIND_COUNT,
  WORLD_NAME_COUNT,
} from './config.js';
import {
  NAME_ENDINGS,
  generateWorldName,
  kindTypeIndex,
  typeWeightForSector,
  worldKindArtSeed,
} from './world-kinds.js';

export const SITE_KINDS = [
  { id: 'observatory', name: 'Observatory', fn: 'bank', glyph: 'dome', effect: 'Banks unbanked points, refills starlight to full and repairs the hull.' },
  { id: 'cache', name: 'Starlight Cache', fn: 'refuel', glyph: 'star', effect: 'A chart-keeper store: +700 starlight when surveyed.' },
  { id: 'garden-anchor', name: 'Garden Anchor', fn: 'refuel', glyph: 'leaf', effect: 'A tended garden world mooring: +350 starlight when surveyed.' },
  { id: 'derelict-hulk', name: 'Derelict Hulk', fn: 'gamble', glyph: 'hulk', effect: 'Salvage gamble: rich points, or a hull-tearing surprise.' },
  { id: 'pilgrim-shrine', name: 'Pilgrim Shrine', fn: 'repair', glyph: 'shrine', effect: 'Quiet repairs: +30 hull when surveyed.' },
  { id: 'wreck-field', name: 'Wreck Field', fn: 'gamble', glyph: 'wreck', effect: 'Pick through the wrecks: points now, risk of damage.' },
  { id: 'signal-buoy', name: 'Signal Buoy', fn: 'info', glyph: 'buoy', effect: 'Its ping reveals the nearest unrevealed system free.' },
  { id: 'comet-rendezvous', name: 'Comet Rendezvous', fn: 'gamble', glyph: 'comet', effect: 'Ride the comet tail: big points, starlight scorched away.' },
  { id: 'rogue-moon', name: 'Rogue Moon', fn: 'info', glyph: 'moon', effect: 'From its shadow, every hazard in this sector is revealed.' },
  { id: 'ancient-gate', name: 'Ancient Gate', fn: 'info', glyph: 'gate', effect: 'The gate remembers: three unrevealed systems are revealed.' },
];

export function siteKindById(siteKindId) {
  return SITE_KINDS.find((site) => site.id === siteKindId) || null;
}

export function sectorGridPosition(sectorIndex) {
  const row = Math.floor(sectorIndex / CHART_COLUMNS);
  const along = sectorIndex % CHART_COLUMNS;
  const col = row % 2 === 0 ? along : CHART_COLUMNS - 1 - along;
  return { col, row };
}

export function sectorRect(sectorIndex) {
  const { col, row } = sectorGridPosition(sectorIndex);
  return {
    x0: col * SECTOR_WIDTH,
    y0: row * SECTOR_HEIGHT,
    x1: (col + 1) * SECTOR_WIDTH,
    y1: (row + 1) * SECTOR_HEIGHT,
  };
}

export function sectorName(sectorIndex) {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const epithets = ['Home Reach', 'Low Verge', 'Lantern Deep', 'Far Meridian', 'Ember Crossing', 'Stillwater', 'High Hollow', 'Last Light'];
  return 'Sector ' + numerals[sectorIndex] + ' · ' + epithets[sectorIndex];
}

export function placeSystemsInSector(sectorIndex, random) {
  const rect = sectorRect(sectorIndex);
  const marginX = 170;
  const marginY = 150;
  const cellW = (SECTOR_WIDTH - marginX * 2) / 3;
  const cellH = (SECTOR_HEIGHT - marginY * 2) / 3;
  const placed = [];
  for (let slot = 0; slot < SYSTEMS_PER_SECTOR; slot++) {
    const gx = slot % 3;
    const gy = Math.floor(slot / 3);
    const baseX = rect.x0 + marginX + gx * cellW + cellW / 2;
    const baseY = rect.y0 + marginY + gy * cellH + cellH / 2;
    let chosen = { x: baseX, y: baseY };
    for (let attempt = 0; attempt < 40; attempt++) {
      const candidate = {
        x: baseX + random.range(-72, 72),
        y: baseY + random.range(-62, 62),
      };
      const clear = placed.every((other) => {
        const dx = other.x - candidate.x;
        const dy = other.y - candidate.y;
        return dx * dx + dy * dy >= SYSTEM_MIN_SEPARATION * SYSTEM_MIN_SEPARATION;
      });
      if (clear) {
        chosen = candidate;
        break;
      }
    }
    placed.push(chosen);
  }
  return placed;
}

function linkNeighbours(systems) {
  for (const system of systems) {
    const sorted = systems
      .filter((other) => other.id !== system.id)
      .map((other) => ({ id: other.id, dist: distanceBetween(system, other) }))
      .sort((a, b) => a.dist - b.dist || a.id - b.id);
    system.neighbours = sorted.slice(0, 3).map((entry) => entry.id);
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
  for (const system of systems) {
    system.neighbours = Array.from(new Set(system.neighbours)).sort((a, b) => a - b);
  }
}

function reachableFrom(systems, startId) {
  const reached = new Set([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const current = systems[queue.pop()];
    for (const nextId of current.neighbours) {
      if (!reached.has(nextId)) {
        reached.add(nextId);
        queue.push(nextId);
      }
    }
  }
  return reached;
}

export function chartIsConnected(systems) {
  return reachableFrom(systems, 0).size === systems.length;
}

export function distanceBetween(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function chartNeighbours(chart, systemId) {
  return chart.systems[systemId].neighbours.map((id) => chart.systems[id]);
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
    let total = 0;
    for (const candidate of candidates) total += candidate.weight;
    let roll = random.next() * total;
    let picked = candidates[candidates.length - 1].kindId;
    for (const candidate of candidates) {
      roll -= candidate.weight;
      if (roll <= 0) {
        picked = candidate.kindId;
        break;
      }
    }
    system.kindId = picked;
    usedKinds.add(picked);
  }
}

function assignNames(systems, random) {
  const combos = [];
  for (let combo = 0; combo < WORLD_NAME_COUNT; combo++) combos.push(combo);
  const shuffled = random.shuffle(combos);
  systems.forEach((system, index) => {
    const combo = shuffled[index];
    const stemIndex = Math.floor(combo / NAME_ENDINGS.length);
    const endingIndex = combo % NAME_ENDINGS.length;
    system.name = generateWorldName(stemIndex, endingIndex);
  });
}

function assignSites(systems, random) {
  const bySector = [];
  for (let sector = 0; sector < SECTOR_COUNT; sector++) {
    bySector.push(systems.filter((system) => system.sector === sector));
  }
  const freeSlots = (sectorSystems) => sectorSystems.filter((system) => !system.siteKindId);
  const claimSite = (sectorSystems, siteKindId) => {
    const free = freeSlots(sectorSystems);
    if (free.length === 0) return null;
    const target = free[random.int(0, free.length - 1)];
    target.siteKindId = siteKindId;
    return target;
  };
  for (let sector = 0; sector < SECTOR_COUNT; sector++) {
    const sectorSystems = bySector[sector];
    if (sector % 2 === 0) claimSite(sectorSystems, 'observatory');
    claimSite(sectorSystems, 'cache');
    if (random.next() < 0.55) claimSite(sectorSystems, 'cache');
    claimSite(sectorSystems, 'garden-anchor');
    const extras = ['derelict-hulk', 'pilgrim-shrine', 'wreck-field', 'signal-buoy', 'comet-rendezvous', 'rogue-moon', 'ancient-gate'];
    const extraCount = random.int(2, 3);
    for (let i = 0; i < extraCount; i++) {
      claimSite(sectorSystems, extras[random.int(0, extras.length - 1)]);
    }
  }
  const homeSector = bySector[0];
  const centre = { x: SECTOR_WIDTH / 2, y: SECTOR_HEIGHT / 2 };
  const home = homeSector
    .slice()
    .sort((a, b) => distanceBetween(a, centre) - distanceBetween(b, centre))[0];
  home.siteKindId = 'observatory';
  return home;
}

function assignRelics(systems, random) {
  const weighted = systems.map((system) => ({
    system,
    weight: 1 + system.sector * 0.85 + random.next() * 0.6,
  }));
  const chosen = [];
  const pool = weighted.slice();
  while (chosen.length < RELIC_COUNT && pool.length > 0) {
    let total = 0;
    for (const entry of pool) total += entry.weight;
    let roll = random.next() * total;
    let pickedIndex = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        pickedIndex = i;
        break;
      }
    }
    chosen.push(pool[pickedIndex].system);
    pool.splice(pickedIndex, 1);
  }
  const relicIds = [];
  for (let relicId = 0; relicId < RELIC_COUNT; relicId++) relicIds.push(relicId);
  const shuffledRelics = random.shuffle(relicIds);
  chosen.forEach((system, index) => {
    system.relicId = shuffledRelics[index];
  });
}

export function generateStarChart(seed, random) {
  const systems = [];
  for (let sector = 0; sector < SECTOR_COUNT; sector++) {
    const positions = placeSystemsInSector(sector, random.fork('sector-' + sector));
    positions.forEach((position, slot) => {
      const id = sector * SYSTEMS_PER_SECTOR + slot;
      systems.push({
        id,
        sector,
        x: position.x,
        y: position.y,
        name: '',
        kindId: 0,
        siteKindId: null,
        siteUsed: false,
        relicId: null,
        relicTaken: false,
        revealed: false,
        charted: false,
        neighbours: [],
        artSeed: worldKindArtSeed(0, id),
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
    seed,
    systems,
    homeSystemId: home.id,
    sectors: Array.from({ length: SECTOR_COUNT }, (_, index) => ({
      index,
      rect: sectorRect(index),
      name: sectorName(index),
    })),
    systemCount: STAR_SYSTEM_COUNT,
    siteKindCount: SITE_KIND_COUNT,
  };
}

export function systemAt(chart, x, y, maxDistance) {
  let best = null;
  let bestDist = maxDistance;
  for (const system of chart.systems) {
    const dist = Math.hypot(system.x - x, system.y - y);
    if (dist < bestDist) {
      best = system;
      bestDist = dist;
    }
  }
  return best;
}

export function sectorOfPoint(x, y) {
  const col = Math.max(0, Math.min(CHART_COLUMNS - 1, Math.floor(x / SECTOR_WIDTH)));
  const row = Math.max(0, Math.min(1, Math.floor(y / SECTOR_HEIGHT)));
  const along = row % 2 === 0 ? col : CHART_COLUMNS - 1 - col;
  return row * CHART_COLUMNS + along;
}

export function chartedInSector(chart, sectorIndex) {
  return chart.systems.filter((system) => system.sector === sectorIndex && system.charted).length;
}

export function nearestSystem(chart, x, y, filter) {
  let best = null;
  let bestDist = Infinity;
  for (const system of chart.systems) {
    if (filter && !filter(system)) continue;
    const dist = Math.hypot(system.x - x, system.y - y);
    if (dist < bestDist) {
      best = system;
      bestDist = dist;
    }
  }
  return best;
}
