// Route planning: a click plots a course, the planner prices it in
// starlight from the ship's real burn profile, and the star-map compares
// a refuel-bent route against the direct line. The reserve warning fires
// when a plotted route would arrive with too little starlight to be safe.
import { ROUTE_FIXED_COST, ROUTE_PER_PX, ROUTE_SCAN_ALLOWANCE, STARLIGHT_CAP } from './config.js';
import { scanStarlightCost } from './scan-pulse.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function routeStarlightCost(distancePx, scans, scanCost) {
  return Math.round(ROUTE_FIXED_COST + distancePx * ROUTE_PER_PX + scans * (scanCost === undefined ? 90 : scanCost));
}

export function routeFlightCost(distancePx) {
  return Math.round(ROUTE_FIXED_COST + distancePx * ROUTE_PER_PX);
}

export function plotCourse(exp, x, y) {
  const distance = Math.hypot(x - exp.ship.x, y - exp.ship.y);
  let targetSystem = null, targetDist = 130;
  for (const system of exp.chart.systems) {
    const dist = Math.hypot(system.x - x, system.y - y);
    if (dist < targetDist) { targetDist = dist; targetSystem = system; }
  }
  exp.course = {
    x: targetSystem ? targetSystem.x : x, y: targetSystem ? targetSystem.y : y,
    systemId: targetSystem ? targetSystem.id : null, distance: Math.round(distance),
    cost: routeStarlightCost(distance, ROUTE_SCAN_ALLOWANCE, scanStarlightCost(exp)),
  };
  exp.counters.routesPlotted++;
  return exp.course;
}

export function reserveWarning(exp, route) {
  const arrival = route.arrivalStarlight, threshold = exp.bonuses.reserveThreshold;
  if (arrival >= threshold) return null;
  return { arrival, threshold, text: 'arrives with ' + arrival + ' — below reserve' };
}

function routeHazards(exp, points) {
  const found = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i], to = points[i + 1];
    const dx = to.x - from.x, dy = to.y - from.y, lengthSq = dx * dx + dy * dy;
    if (lengthSq === 0) continue;
    for (const zone of exp.hazards) {
      const t = Math.max(0, Math.min(1, ((zone.x - from.x) * dx + (zone.y - from.y) * dy) / lengthSq));
      if (Math.hypot(zone.x - (from.x + dx * t), zone.y - (from.y + dy * t)) < zone.radius + 60 && !found.includes(zone.kindId)) found.push(zone.kindId);
    }
  }
  return found;
}

function buildRoute(exp, points, refuelIndex) {
  const scanCost = scanStarlightCost(exp), legs = [];
  let totalDistance = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const distance = D(points[i + 1], points[i]);
    totalDistance += distance;
    legs.push({
      fromId: points[i].systemId === undefined ? null : points[i].systemId,
      toId: points[i + 1].systemId === undefined ? null : points[i + 1].systemId,
      distance: Math.round(distance), cost: Math.round(distance * ROUTE_PER_PX) + (i === 0 ? ROUTE_FIXED_COST : 0),
    });
  }
  const scans = Math.max(1, Math.round(totalDistance / 1600)), hazards = routeHazards(exp, points);
  const cost = Math.round(routeStarlightCost(totalDistance, scans, scanCost) * (1 + hazards.length * 0.08));
  let arrival = exp.ship.starlight - cost, caches = 0;
  if (refuelIndex) {
    let distBefore = 0;
    for (let i = 0; i < refuelIndex; i++) distBefore += legs[i].distance;
    const spentBefore = ROUTE_FIXED_COST + distBefore * ROUTE_PER_PX + Math.round(distBefore / 1600) * scanCost;
    const refuelSystem = exp.chart.systems[points[refuelIndex].systemId];
    const gain = refuelSystem.siteKindId === 'observatory' ? STARLIGHT_CAP : 700;
    arrival = Math.min(STARLIGHT_CAP, exp.ship.starlight - spentBefore + gain) - (cost - spentBefore);
    caches = 1;
  }
  const route = { points, legs, totalDistance: Math.round(totalDistance), scans, cost, caches, hazards, arrivalStarlight: Math.round(arrival), refuelAt: refuelIndex ? points[refuelIndex].systemId : null };
  route.warning = reserveWarning(exp, route);
  return route;
}

export function compareRoutes(exp, targetSystemId) {
  const target = exp.chart.systems[targetSystemId];
  if (!target) return null;
  const start = { x: exp.ship.x, y: exp.ship.y, systemId: null };
  const goal = { x: target.x, y: target.y, systemId: target.id };
  if (D(goal, start) < 60) return null;
  const direct = buildRoute(exp, [start, goal], null);
  let refuelSystem = null, refuelDist = Infinity;
  for (const system of exp.chart.systems) {
    if (system.siteKindId !== 'cache' && system.siteKindId !== 'observatory' && system.siteKindId !== 'garden-anchor') continue;
    if (system.id === targetSystemId) continue;
    if (system.siteUsed && system.siteKindId !== 'observatory') continue;
    const dist = D(system, start) + D(target, system);
    if (dist < refuelDist) { refuelDist = dist; refuelSystem = system; }
  }
  const viaRefuel = refuelSystem ? buildRoute(exp, [start, { x: refuelSystem.x, y: refuelSystem.y, systemId: refuelSystem.id }, goal], 1) : direct;
  return { routeA: viaRefuel, routeB: direct, targetSystemId };
}
