// The scan pulse: starlight spent up front, a brass ring expanding to the
// scan radius, systems revealed as the front passes them. Dark nebulae
// swallow the pulse inside their zones, so some chart must be flown to.
import { SCAN_COOLDOWN_SECONDS, SCAN_RING_SECONDS } from './config.js';

export function scanStarlightCost(exp) { return exp.bonuses.scanCost; }

export function scanRadiusFor(exp) { return exp.bonuses.scanRadius; }

export function pointInsideZones(x, y, zones) {
  for (const zone of zones) {
    const dx = x - zone.x, dy = y - zone.y;
    if (dx * dx + dy * dy <= zone.radius * zone.radius) return zone;
  }
  return null;
}

export function revealWithinRadius(chart, x, y, radius, blindZones) {
  const revealedIds = [];
  const originZone = pointInsideZones(x, y, blindZones);
  for (const system of chart.systems) {
    if (Math.hypot(system.x - x, system.y - y) > radius) continue;
    const systemZone = pointInsideZones(system.x, system.y, blindZones);
    if (systemZone && originZone !== systemZone) continue;
    if (!system.revealed) revealedIds.push(system.id);
  }
  return revealedIds;
}

export function castScanPulse(exp, blindZones) {
  const cost = scanStarlightCost(exp);
  if (exp.ship.starlight < cost) return { cast: false, reason: 'starlight', cost, revealedIds: [], revealedCount: 0 };
  if (exp.scanCooldown > 0) return { cast: false, reason: 'cooldown', cost, revealedIds: [], revealedCount: 0 };
  exp.ship.starlight -= cost;
  const radius = scanRadiusFor(exp);
  const revealedIds = revealWithinRadius(exp.chart, exp.ship.x, exp.ship.y, radius, blindZones);
  for (const id of revealedIds) exp.chart.systems[id].revealed = true;
  exp.scan = { active: true, t: 0, cx: exp.ship.x, cy: exp.ship.y, radius, cost, revealedIds, revealedCount: revealedIds.length, pingedIds: [] };
  exp.scanCooldown = SCAN_COOLDOWN_SECONDS;
  return { cast: true, cost, revealedIds, revealedCount: revealedIds.length, radius };
}

export function scanRingRadiusAt(scan) {
  if (!scan || !scan.active) return 0;
  const fraction = Math.min(1, scan.t / SCAN_RING_SECONDS);
  return scan.radius * (1 - Math.pow(1 - fraction, 2));
}

export function updateScanPulse(exp, dt) {
  if (exp.scanCooldown > 0) exp.scanCooldown = Math.max(0, exp.scanCooldown - dt);
  if (!exp.scan || !exp.scan.active) return;
  exp.scan.t += dt;
  const front = scanRingRadiusAt(exp.scan);
  for (const id of exp.scan.revealedIds) {
    if (exp.scan.pingedIds.includes(id)) continue;
    const system = exp.chart.systems[id];
    if (Math.hypot(system.x - exp.scan.cx, system.y - exp.scan.cy) <= front) exp.scan.pingedIds.push(id);
  }
  if (exp.scan.t >= SCAN_RING_SECONDS + 0.9) exp.scan.active = false;
}
