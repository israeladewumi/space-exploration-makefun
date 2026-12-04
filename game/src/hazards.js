// Hazards: nine kinds of trouble seeded across the chart, biased to the
// deeper sectors. Warnings come from live geometry — the banner always
// names the nearest zone and its distance.
import { HAZARD_COUNT, HAZARD_WARNING_RANGE, SECTOR_COUNT } from './config.js';
import { sectorRect } from './star-chart.js';

export const HAZARD_KINDS = [
  { id: 'solar-flare', name: 'Solar Flare', effect: 'hull', hullPerSecond: 6, colour: '#c2521d', rule: 'Burns hull 6/s inside.' },
  { id: 'debris-shoal', name: 'Debris Shoal', effect: 'hull-push', hullPerSecond: 4, colour: '#6e6257', rule: '4 hull/s and a sideways shove.' },
  { id: 'gravity-reef', name: 'Gravity Reef', effect: 'pull', hullPerSecond: 0, colour: '#4a5d8a', rule: 'Drags the ship to its centre.' },
  { id: 'ion-storm', name: 'Ion Storm', effect: 'drain', hullPerSecond: 3, drainPerSecond: 18, colour: '#5a5f8a', rule: 'Drains 18 starlight and 3 hull per second.' },
  { id: 'comet-swarm', name: 'Comet Swarm', effect: 'hull', hullPerSecond: 5, colour: '#3f7d8c', rule: 'Batters hull 5/s.' },
  { id: 'dark-nebula', name: 'Dark Nebula', effect: 'blind', hullPerSecond: 0, colour: '#3a3548', rule: 'Scans cannot reveal inside; fly closer.' },
  { id: 'pirate-beacon', name: 'Pirate Beacon', effect: 'lure', hullPerSecond: 0, colour: '#a33b3b', rule: 'False cache: closing in costs 150 starlight.' },
  { id: 'hull-leeches', name: 'Hull Leeches', effect: 'hull-drag', hullPerSecond: 3, colour: '#5d7a3a', rule: '3 hull/s and heavy drag.' },
  { id: 'the-stillness', name: 'The Stillness', effect: 'still', hullPerSecond: 0, colour: '#7a7f8c', rule: 'Drift dies: velocity bleeds to stillness.' },
];
const distTo = (x, y, p) => Math.hypot(p.x - x, p.y - y);

export function hazardKindById(hazardKindId) { return HAZARD_KINDS.find((kind) => kind.id === hazardKindId) || null; }

export function placeHazardZones(chart, random) {
  const zones = [], zoneCount = 11, home = chart.systems[chart.homeSystemId];
  const damagingKind = (kindId) => { const kind = hazardKindById(kindId); return kind && kind.hullPerSecond > 0; };
  const systemKeepsSafeSurveyRing = (system, candidate) => {
    let safePoints = 0;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const x = system.x + Math.cos(angle) * 78, y = system.y + Math.sin(angle) * 78;
      if (distTo(x, y, candidate) < candidate.radius + 10) continue;
      if (!zones.some((zone) => damagingKind(zone.kindId) && distTo(x, y, zone) < zone.radius + 10)) safePoints++;
    }
    return safePoints >= 4;
  };
  const positionIsFair = (x, y, radius, kindId) => {
    if (distTo(x, y, home) < radius + 220) return false;
    for (const system of chart.systems) if (distTo(x, y, system) < radius - 70) return false;
    if (damagingKind(kindId)) {
      const candidate = { x, y, radius };
      for (const system of chart.systems) {
        if (distTo(x, y, system) > radius + 220) continue;
        if (!systemKeepsSafeSurveyRing(system, candidate)) return false;
      }
    }
    return true;
  };
  const findFairSpot = (rect, radius, kindId) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = random.range(rect.x0 + 190, rect.x1 - 190), y = random.range(rect.y0 + 170, rect.y1 - 170);
      if (positionIsFair(x, y, radius, kindId)) return { x, y, radius };
    }
    for (let attempt = 0; attempt < 80; attempt++) {
      const shrunk = Math.max(135, radius - attempt * 2);
      const x = random.range(140, 4260), y = random.range(140, 1660);
      if (positionIsFair(x, y, shrunk, kindId)) return { x, y, radius: shrunk };
    }
    let best = null, bestClearance = -Infinity;
    for (let gx = 200; gx <= 4200; gx += 200) {
      for (let gy = 200; gy <= 1600; gy += 200) {
        let clearance = distTo(gx, gy, home) - 220;
        for (const system of chart.systems) clearance = Math.min(clearance, distTo(gx, gy, system) + 70);
        if (clearance > bestClearance) { bestClearance = clearance; best = { x: gx, y: gy, radius: Math.max(120, Math.min(radius, clearance)) }; }
      }
    }
    return best;
  };
  const pushZone = (id, kindId, sector, spot) => zones.push({ id, kindId, sector, x: spot.x, y: spot.y, radius: spot.radius, revealed: false, weathered: false, lureSprung: false });
  for (let i = 0; i < zoneCount; i++) {
    const sector = Math.min(SECTOR_COUNT - 1, Math.floor(Math.pow(random.next(), 0.62) * SECTOR_COUNT));
    const kind = HAZARD_KINDS[random.int(0, HAZARD_COUNT - 1)];
    pushZone(i, kind.id, sector, findFairSpot(sectorRect(sector), random.range(170, 265), kind.id));
  }
  pushZone(zoneCount, 'ion-storm', 5, findFairSpot(sectorRect(5), 290, 'ion-storm'));
  return zones;
}

export function zoneDistance(zone, x, y) { return Math.max(0, Math.hypot(zone.x - x, zone.y - y) - zone.radius); }

export function shipInsideZone(zone, x, y) { return Math.hypot(zone.x - x, zone.y - y) <= zone.radius; }

export function hazardWarningFor(exp) {
  let nearest = null, nearestDist = Infinity;
  for (const zone of exp.hazards) {
    const dist = zoneDistance(zone, exp.ship.x, exp.ship.y);
    if (dist < nearestDist) { nearestDist = dist; nearest = zone; }
  }
  if (!nearest || nearestDist > HAZARD_WARNING_RANGE) return null;
  const kind = hazardKindById(nearest.kindId), inside = shipInsideZone(nearest, exp.ship.x, exp.ship.y);
  return { zone: nearest, kind, distance: Math.round(nearestDist), inside, risk: inside ? 3 : nearestDist < 320 ? 2 : 1, text: kind.name.toUpperCase() + ' — ' + Math.round(nearestDist) + ' px' };
}

export function applyHazardEffect(exp, zone, dt) {
  const kind = hazardKindById(zone.kindId), ship = exp.ship;
  const events = { hullDamage: 0, starlightDrain: 0, damaged: false };
  if (!kind || !shipInsideZone(zone, ship.x, ship.y)) return events;
  zone.revealed = true;
  if (kind.hullPerSecond > 0) {
    const damage = kind.hullPerSecond * exp.bonuses.hullDamageFactor * dt;
    ship.hull = Math.max(0, ship.hull - damage);
    events.hullDamage += damage;
    events.damaged = true;
  }
  if (kind.effect === 'drain') {
    const drain = Math.min(ship.starlight, kind.drainPerSecond * dt);
    ship.starlight -= drain; events.starlightDrain += drain;
  } else if (kind.effect === 'hull-push') {
    const angle = Math.atan2(ship.y - zone.y, ship.x - zone.x) + Math.PI / 2;
    ship.vx += Math.cos(angle) * 26 * dt; ship.vy += Math.sin(angle) * 26 * dt;
  } else if (kind.effect === 'pull') {
    const dx = zone.x - ship.x, dy = zone.y - ship.y, dist = Math.max(40, Math.hypot(dx, dy));
    ship.vx += (dx / dist) * 34 * dt; ship.vy += (dy / dist) * 34 * dt;
  } else if (kind.effect === 'hull-drag') {
    const drag = Math.max(0, 1 - dt * 0.85); ship.vx *= drag; ship.vy *= drag;
  } else if (kind.effect === 'still') {
    const still = Math.max(0, 1 - dt * 1.9); ship.vx *= still; ship.vy *= still;
  } else if (kind.effect === 'lure' && !zone.lureSprung) {
    if (Math.hypot(zone.x - ship.x, zone.y - ship.y) < zone.radius * 0.55) {
      zone.lureSprung = true;
      const taken = Math.min(ship.starlight, 150);
      ship.starlight -= taken; events.starlightDrain += taken; events.lureSprung = true;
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
    if (!inside && zone.entered && !zone.weathered) { zone.weathered = true; zone.entered = false; totals.weatheredNow.push(zone); }
  }
  return totals;
}

export function blindZonesOf(exp) { return exp.hazards.filter((zone) => zone.kindId === 'dark-nebula'); }

export function revealHazardsInSector(exp, sectorIndex) {
  let revealed = 0;
  for (const zone of exp.hazards) if (zone.sector === sectorIndex && !zone.revealed) { zone.revealed = true; revealed++; }
  return revealed;
}
