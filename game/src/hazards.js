// Hazards: nine kinds of trouble seeded across the chart, biased to the
// deeper sectors and the route chokepoints. Warnings come from live
// geometry — the banner always names the nearest zone and its distance.
import {
  HAZARD_COUNT,
  HAZARD_WARNING_RANGE,
  SECTOR_COUNT,
} from './config.js';
import { sectorRect } from './star-chart.js';

export const HAZARD_KINDS = [
  { id: 'solar-flare', name: 'Solar Flare', effect: 'hull', hullPerSecond: 6, glyph: 'flare', colour: '#c2521d', rule: 'Flare wash burns the hull 6 per second inside the zone.' },
  { id: 'debris-shoal', name: 'Debris Shoal', effect: 'hull-push', hullPerSecond: 4, glyph: 'debris', colour: '#6e6257', rule: 'Wreckage strikes for 4 hull per second and shoves the ship sideways.' },
  { id: 'gravity-reef', name: 'Gravity Reef', effect: 'pull', hullPerSecond: 0, glyph: 'reef', colour: '#4a5d8a', rule: 'The reef drags the ship toward its centre; thrust out or be held.' },
  { id: 'ion-storm', name: 'Ion Storm', effect: 'drain', hullPerSecond: 3, drainPerSecond: 18, glyph: 'storm', colour: '#5a5f8a', rule: 'The storm drains 18 starlight and 3 hull per second.' },
  { id: 'comet-swarm', name: 'Comet Swarm', effect: 'hull', hullPerSecond: 5, glyph: 'comet', colour: '#3f7d8c', rule: 'Comet fragments batter the hull for 5 per second.' },
  { id: 'dark-nebula', name: 'Dark Nebula', effect: 'blind', hullPerSecond: 0, glyph: 'nebula', colour: '#3a3548', rule: 'Scan pulses cannot reveal systems inside the nebula; fly closer.' },
  { id: 'pirate-beacon', name: 'Pirate Beacon', effect: 'lure', hullPerSecond: 0, glyph: 'beacon', colour: '#a33b3b', rule: 'A false cache marker: closing in costs 150 starlight to the beacon crew.' },
  { id: 'hull-leeches', name: 'Hull Leeches', effect: 'hull-drag', hullPerSecond: 3, glyph: 'leech', colour: '#5d7a3a', rule: 'Leeches gnaw 3 hull per second and drag the ship slow.' },
  { id: 'the-stillness', name: 'The Stillness', effect: 'still', hullPerSecond: 0, glyph: 'still', colour: '#7a7f8c', rule: 'Drift dies here: velocity bleeds away until the ship hangs still.' },
];

export function hazardKindById(hazardKindId) {
  return HAZARD_KINDS.find((kind) => kind.id === hazardKindId) || null;
}

export function placeHazardZones(chart, random) {
  const zones = [];
  const zoneCount = 11;
  const home = chart.systems[chart.homeSystemId];
  const damagingKind = (kindId) => {
    const kind = HAZARD_KINDS.find((entry) => entry.id === kindId);
    return kind && kind.hullPerSecond > 0;
  };
  const systemKeepsSafeSurveyRing = (system, candidate) => {
    let safePoints = 0;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const x = system.x + Math.cos(angle) * 78;
      const y = system.y + Math.sin(angle) * 78;
      if (Math.hypot(candidate.x - x, candidate.y - y) < candidate.radius + 10) continue;
      let blocked = false;
      for (const zone of zones) {
        if (!damagingKind(zone.kindId)) continue;
        if (Math.hypot(zone.x - x, zone.y - y) < zone.radius + 10) {
          blocked = true;
          break;
        }
      }
      if (!blocked) safePoints++;
    }
    return safePoints >= 4;
  };
  const positionIsFair = (x, y, radius, kindId) => {
    if (Math.hypot(home.x - x, home.y - y) < radius + 220) return false;
    for (const system of chart.systems) {
      if (Math.hypot(system.x - x, system.y - y) < radius - 70) return false;
    }
    if (damagingKind(kindId)) {
      const candidate = { x, y, radius };
      for (const system of chart.systems) {
        if (Math.hypot(system.x - x, system.y - y) > radius + 220) continue;
        if (!systemKeepsSafeSurveyRing(system, candidate)) return false;
      }
    }
    return true;
  };
  const findFairSpot = (rect, radius, kindId) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = random.range(rect.x0 + 190, rect.x1 - 190);
      const y = random.range(rect.y0 + 170, rect.y1 - 170);
      if (positionIsFair(x, y, radius, kindId)) return { x, y, radius };
    }
    for (let attempt = 0; attempt < 80; attempt++) {
      const shrunk = Math.max(135, radius - attempt * 2);
      const x = random.range(140, 4260);
      const y = random.range(140, 1660);
      if (positionIsFair(x, y, shrunk, kindId)) return { x, y, radius: shrunk };
    }
    let best = null;
    let bestClearance = -Infinity;
    for (let gx = 200; gx <= 4200; gx += 200) {
      for (let gy = 200; gy <= 1600; gy += 200) {
        let clearance = Math.hypot(home.x - gx, home.y - gy) - 220;
        for (const system of chart.systems) {
          clearance = Math.min(clearance, Math.hypot(system.x - gx, system.y - gy) + 70);
        }
        if (clearance > bestClearance) {
          bestClearance = clearance;
          best = { x: gx, y: gy, radius: Math.max(120, Math.min(radius, clearance)) };
        }
      }
    }
    return best;
  };
  for (let i = 0; i < zoneCount; i++) {
    const sectorBias = random.next();
    const sector = Math.min(SECTOR_COUNT - 1, Math.floor(Math.pow(sectorBias, 0.62) * SECTOR_COUNT));
    const rect = sectorRect(sector);
    const kind = HAZARD_KINDS[random.int(0, HAZARD_COUNT - 1)];
    const spot = findFairSpot(rect, random.range(170, 265), kind.id);
    zones.push({
      id: i,
      kindId: kind.id,
      sector,
      x: spot.x,
      y: spot.y,
      radius: spot.radius,
      revealed: false,
      weathered: false,
      lureSprung: false,
    });
  }
  const stormSector = 5;
  const stormSpot = findFairSpot(sectorRect(stormSector), 290, 'ion-storm');
  zones.push({
    id: zoneCount,
    kindId: 'ion-storm',
    sector: stormSector,
    x: stormSpot.x,
    y: stormSpot.y,
    radius: stormSpot.radius,
    revealed: false,
    weathered: false,
    lureSprung: false,
  });
  return zones;
}

export function zoneDistance(zone, x, y) {
  return Math.max(0, Math.hypot(zone.x - x, zone.y - y) - zone.radius);
}

export function shipInsideZone(zone, x, y) {
  return Math.hypot(zone.x - x, zone.y - y) <= zone.radius;
}

export function hazardWarningFor(exp) {
  let nearest = null;
  let nearestDist = Infinity;
  for (const zone of exp.hazards) {
    const dist = zoneDistance(zone, exp.ship.x, exp.ship.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = zone;
    }
  }
  if (!nearest || nearestDist > HAZARD_WARNING_RANGE) return null;
  const kind = hazardKindById(nearest.kindId);
  const inside = shipInsideZone(nearest, exp.ship.x, exp.ship.y);
  return {
    zone: nearest,
    kind,
    distance: Math.round(nearestDist),
    inside,
    risk: inside ? 3 : nearestDist < 320 ? 2 : 1,
    text: kind.name.toUpperCase() + ' — ' + Math.round(nearestDist) + ' px',
  };
}

export function applyHazardEffect(exp, zone, dt) {
  const kind = hazardKindById(zone.kindId);
  const events = { hullDamage: 0, starlightDrain: 0, damaged: false };
  if (!kind || !shipInsideZone(zone, exp.ship.x, exp.ship.y)) return events;
  zone.revealed = true;
  if (kind.hullPerSecond > 0) {
    const damage = kind.hullPerSecond * exp.bonuses.hullDamageFactor * dt;
    exp.ship.hull = Math.max(0, exp.ship.hull - damage);
    events.hullDamage += damage;
    events.damaged = true;
  }
  if (kind.effect === 'drain') {
    const drain = Math.min(exp.ship.starlight, kind.drainPerSecond * dt);
    exp.ship.starlight -= drain;
    events.starlightDrain += drain;
  }
  if (kind.effect === 'hull-push') {
    const angle = Math.atan2(exp.ship.y - zone.y, exp.ship.x - zone.x) + Math.PI / 2;
    exp.ship.vx += Math.cos(angle) * 26 * dt;
    exp.ship.vy += Math.sin(angle) * 26 * dt;
  }
  if (kind.effect === 'pull') {
    const dx = zone.x - exp.ship.x;
    const dy = zone.y - exp.ship.y;
    const dist = Math.max(40, Math.hypot(dx, dy));
    exp.ship.vx += (dx / dist) * 34 * dt;
    exp.ship.vy += (dy / dist) * 34 * dt;
  }
  if (kind.effect === 'hull-drag') {
    const drag = Math.max(0, 1 - dt * 0.85);
    exp.ship.vx *= drag;
    exp.ship.vy *= drag;
  }
  if (kind.effect === 'still') {
    const still = Math.max(0, 1 - dt * 1.9);
    exp.ship.vx *= still;
    exp.ship.vy *= still;
  }
  if (kind.effect === 'lure' && !zone.lureSprung) {
    const centreDist = Math.hypot(zone.x - exp.ship.x, zone.y - exp.ship.y);
    if (centreDist < zone.radius * 0.55) {
      zone.lureSprung = true;
      const taken = Math.min(exp.ship.starlight, 150);
      exp.ship.starlight -= taken;
      events.starlightDrain += taken;
      events.lureSprung = true;
    }
  }
  return events;
}

export function updateHazards(exp, dt) {
  const totals = { hullDamage: 0, starlightDrain: 0, damaged: false, weatheredNow: [], lureSprung: false };
  for (const zone of exp.hazards) {
    const inside = shipInsideZone(zone, exp.ship.x, exp.ship.y);
    const events = applyHazardEffect(exp, zone, dt);
    totals.hullDamage += events.hullDamage;
    totals.starlightDrain += events.starlightDrain;
    if (events.damaged) totals.damaged = true;
    if (events.lureSprung) totals.lureSprung = true;
    if (inside) zone.entered = true;
    if (!inside && zone.entered && !zone.weathered) {
      zone.weathered = true;
      zone.entered = false;
      totals.weatheredNow.push(zone);
    }
  }
  return totals;
}

export function blindZonesOf(exp) {
  return exp.hazards.filter((zone) => zone.kindId === 'dark-nebula');
}

export function revealHazardsInSector(exp, sectorIndex) {
  let revealed = 0;
  for (const zone of exp.hazards) {
    if (zone.sector === sectorIndex && !zone.revealed) {
      zone.revealed = true;
      revealed++;
    }
  }
  return revealed;
}
