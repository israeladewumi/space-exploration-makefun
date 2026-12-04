// Staged screenshot scenes: each one plays the expedition honestly through
// the game's own functions — flying, scanning, surveying, banking — and
// freezes a late-game moment for the camera. Counters are read from the
// run, never assigned. One seed stages all four shots.
import { STAR_SYSTEM_COUNT } from './config.js';
import { nearestSystem } from './star-chart.js';
import { hazardWarningFor } from './hazards.js';
import { compareRoutes, plotCourse } from './route-planner.js';
import { ownedInSet, relicById } from './relics.js';
import { autopilotStep, dockNow, flyTo, playCasual, refuelNow, scanNow, setScreen, startExpedition, surveyNow, tickExpedition } from './main.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const uncharted = (e) => e.chart.systems.filter((sys) => !sys.charted);
const chartedIn = (e, sector) => e.chart.systems.filter((sys) => sys.sector === sector && sys.charted).length;
const noSetCompletion = (e, sys) => sys.relicId === null || ownedInSet(e.ownedRelics, relicById(sys.relicId).setId) <= 5;

export function markShotReady() { window.__shotReady = true; }

function freshMeta() { return { bestScore: 0, expeditionsCompleted: 0, metKinds: [], bestMedals: 0 }; }
function avoidSet(e) { if (!e.stagingAvoid) e.stagingAvoid = new Set(); return e.stagingAvoid; }

function plotCourseTo(e, systemId) {
  const sys = e.chart.systems[systemId];
  plotCourse(e, sys.x, sys.y);
  e.routeComparison = compareRoutes(e, systemId);
  return e.routeComparison;
}

function advanceSeconds(e, seconds) {
  const steps = Math.round(seconds / (1 / 30));
  for (let i = 0; i < steps; i++) autopilotStep(e, {});
}

function advanceScanTo(e, fraction) {
  const targetT = 1.2 * fraction;
  let guard = 0;
  while (e.scan && e.scan.t < targetT && guard < 200) { autopilotStep(e, {}); guard++; }
}

function surveyPick(e, filter) {
  const avoid = avoidSet(e);
  for (let attempt = 0; attempt < 4; attempt++) {
    const target = nearestSystem(e.chart, e.ship.x, e.ship.y, (sys) => !avoid.has(sys.id) && filter(sys));
    if (!target) return false;
    if (surveyNow(e, target)) return true;
    avoid.add(target.id);
  }
  return false;
}

const surveyOrdinary = (e, spare) => surveyPick(e, (sys) => !sys.charted && sys.relicId === null && sys.siteKindId !== 'observatory' && (!spare || sys.sector < 2 || chartedIn(e, sys.sector) < 8));
const surveyUnmetOrdinary = (e) => surveyPick(e, (sys) => !sys.charted && sys.relicId === null && sys.siteKindId !== 'observatory' && !e.metKinds.has(sys.kindId));
const surveyShrine = (e) => surveyPick(e, (sys) => !sys.charted && sys.siteKindId === 'pilgrim-shrine');

function findRelicTarget(e) {
  const relics = e.chart.systems.filter((sys) => !sys.charted && sys.relicId !== null && (sys.sector < 2 || chartedIn(e, sys.sector) < 8));
  relics.sort((a, b) => a.sector - b.sector);
  return relics[0] || null;
}

function scanBurn(e, targetStarlight, maxScans) {
  let guard = 0;
  while (e.ship.starlight > targetStarlight && guard < maxScans && !e.endState) { guard++; scanNow(e); }
}

function thrustToward(e, x, y, steps, boost, stopAt) {
  for (let i = 0; i < steps && !e.endState; i++) {
    if (stopAt && stopAt()) break;
    const dx = x - e.ship.x, dy = y - e.ship.y, len = Math.hypot(dx, dy) || 1;
    tickExpedition(e, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: Boolean(boost) });
  }
}

function nearestZone(e, filter) {
  let zone = null, best = Infinity;
  for (const cand of e.hazards) {
    if (filter && !filter(cand)) continue;
    const dist = D(cand, e.ship);
    if (dist < best) { best = dist; zone = cand; }
  }
  return zone;
}

function weatherExtraZone(e) {
  const zone = nearestZone(e, (cand) => !cand.weathered);
  if (!zone) return;
  flyTo(e, zone.x, zone.y, { arriveRadius: Math.round(zone.radius * 0.5) });
  thrustToward(e, zone.x, zone.y, 90, false, null);
  flyTo(e, zone.x + zone.radius + 300, zone.y, { arriveRadius: 60 });
}

function weatherHull(e, targetHull) {
  let guard = 0;
  while (e.ship.hull > targetHull && guard < 3 && !e.endState) {
    guard++;
    const zone = nearestZone(e, (cand) => cand.kindId === 'solar-flare' || cand.kindId === 'debris-shoal' || cand.kindId === 'comet-swarm' || cand.kindId === 'ion-storm');
    if (!zone) break;
    flyTo(e, zone.x, zone.y, { arriveRadius: Math.round(zone.radius * 0.4) });
    thrustToward(e, zone.x, zone.y, 300, false, () => e.ship.hull <= targetHull);
    flyTo(e, zone.x + zone.radius + 260, zone.y, { arriveRadius: 60 });
  }
}

function stageCoverExpedition(seed) {
  const e = startExpedition(seed, freshMeta()), c = e.counters, s = e.ship;
  playCasual(e, { targetSystems: 32, bankThreshold: 160000, preferMetKinds: true, spareSectorCompletion: true });
  dockNow(e);
  let guard = 0;
  while (c.systemsCharted < 46 && guard < 16) { guard++; if (!surveyOrdinary(e, true)) break; }
  guard = 0;
  while (c.relicsRecovered < 22 && guard < 5) {
    guard++;
    const relicTarget = findRelicTarget(e);
    if (!relicTarget) break;
    if (e.unbanked > 420000) dockNow(e);
    if (!relicTarget.revealed) { flyTo(e, relicTarget.x, relicTarget.y, { arriveRadius: 260 }); scanNow(e); }
    if (!surveyNow(e, relicTarget)) break;
  }
  guard = 0;
  while (c.systemsCharted < 57 && guard < 20) {
    guard++;
    if (s.hull < 75 || e.unbanked > 420000) dockNow(e);
    const pool = e.chart.systems.filter((sys) => !sys.charted && sys.siteKindId !== 'observatory' && !avoidSet(e).has(sys.id) && (sys.sector < 2 || chartedIn(e, sys.sector) < 8));
    const ordinary = pool.filter((sys) => sys.relicId === null);
    let candidates = (ordinary.length > 0 ? ordinary : pool.filter((sys) => c.relicsRecovered < 33))
      .sort((a, b) => {
        const aMet = e.metKinds.has(a.kindId) ? 1 : 0, bMet = e.metKinds.has(b.kindId) ? 1 : 0;
        if (aMet !== bMet) return aMet - bMet;
        const aRelic = a.relicId === null ? 0 : 1, bRelic = b.relicId === null ? 0 : 1;
        if (aRelic !== bRelic) return aRelic - bRelic;
        return a.sector - b.sector;
      });
    if (candidates.length === 0) {
      dockNow(e);
      candidates = e.chart.systems.filter((sys) => !sys.charted && sys.relicId === null).sort((a, b) => a.sector - b.sector);
    }
    if (candidates.length === 0) break;
    if (!surveyNow(e, candidates[0])) avoidSet(e).add(candidates[0].id);
  }
  guard = 0;
  while (e.sol < 72 && s.starlight > 1450 && guard < 24) { guard++; scanNow(e); }
  dockNow(e);
  if (s.hull > 90) weatherHull(e, 88);
  // High-value relic surveys rebuild the unbanked pile after the dock.
  const zoneEdge = (sys) => Math.min(...e.hazards.map((z) => D(z, sys) - z.radius));
  const rebuildSurvey = () => {
    const cands = e.chart.systems
      .filter((sys) => !sys.charted && sys.relicId !== null)
      .map((sys) => {
        const completing = ownedInSet(e.ownedRelics, relicById(sys.relicId).setId) === 7;
        return { sys, estimate: (17600 + (completing ? 35000 : 0)) * (sys.sector + 1), edge: zoneEdge(sys) };
      });
    const safe = cands.filter((en) => en.edge > 150 && en.estimate >= 210000 && en.estimate <= 440000).sort((a, b) => a.estimate - b.estimate)[0];
    const risky = cands.filter((en) => en.edge <= 40 && en.estimate >= 110000 && en.estimate <= 230000).sort((a, b) => a.estimate - b.estimate)[0];
    const pick = safe || risky || cands.sort((a, b) => b.estimate - a.estimate)[0];
    return pick ? surveyNow(e, pick.sys) : false;
  };
  guard = 0;
  while ((e.unbanked < 200000 || e.unbanked > 500000) && guard < 3) {
    guard++;
    if (e.unbanked > 500000) dockNow(e);
    if (!rebuildSurvey()) break;
  }
  if (e.unbanked < 200000) surveyOrdinary(e, false);
  scanBurn(e, 1950, 16);
  return e;
}

export function stageCoverScan(seed) {
  const e = stageCoverExpedition(seed);
  const zone = nearestZone(e, null);
  if (zone) flyTo(e, zone.x, zone.y, { arriveRadius: zone.radius + 420 });
  autopilotStep(e, { scan: true });
  advanceScanTo(e, 0.7);
  for (let i = 0; i < 11; i++) tickExpedition(e, 1 / 30, { thrustX: 0.7, thrustY: -0.4, boost: false });
  setScreen(e, 'chart');
  return e;
}

export function stageSurveyCloseUp(seed) {
  const e = startExpedition(seed, freshMeta()), s = e.ship;
  playCasual(e, { targetSystems: 40, bankThreshold: 240000 });
  dockNow(e);
  const near = (filter) => nearestSystem(e.chart, s.x, s.y, filter);
  let closeUp = near((sys) => !sys.charted && sys.revealed && sys.relicId !== null && sys.sector >= 3 && noSetCompletion(e, sys));
  if (!closeUp) closeUp = near((sys) => !sys.charted && sys.revealed && sys.relicId !== null && sys.sector >= 3);
  if (!closeUp) closeUp = near((sys) => !sys.charted && sys.revealed);
  if (closeUp) surveyNow(e, closeUp);
  for (let attempt = 0; attempt < 3 && e.unbanked < 170000; attempt++) if (!surveyOrdinary(e, false)) break;
  if (s.hull < 74 && s.hull >= 55) surveyShrine(e);
  if (s.hull < 55) {
    dockNow(e);
    for (let attempt = 0; attempt < 3 && e.unbanked < 170000; attempt++) if (!surveyOrdinary(e, false)) break;
  }
  if (s.starlight > 2000) scanBurn(e, 1650, 20);
  if (s.hull < 72 && s.hull >= 55) surveyShrine(e);
  advanceSeconds(e, 0.4);
  setScreen(e, 'survey');
  return e;
}

export function stageAtlas(seed) {
  const e = stageCoverExpedition(seed);
  advanceSeconds(e, 0.3);
  setScreen(e, 'atlas');
  return e;
}

export function stageMeridianEndgame(seed) {
  const meta = freshMeta();
  for (let prior = 0; prior < 3; prior++) playCasual(startExpedition(seed, meta), { targetSystems: STAR_SYSTEM_COUNT, bankThreshold: 240000 });
  const e = startExpedition(seed, meta), c = e.counters, s = e.ship;
  playCasual(e, { targetSystems: 64, bankThreshold: 260000 });
  let guard = 0;
  while (c.systemsCharted < STAR_SYSTEM_COUNT - 4 && guard < 40 && !e.endState) {
    guard++;
    const remaining = uncharted(e), sectorSeven = remaining.filter((sys) => sys.sector === 7);
    const target = sectorSeven.length > 2 ? sectorSeven[0] : (remaining.find((sys) => sys.sector !== 7) || null);
    if (!target) break;
    if (e.unbanked > 520000) dockNow(e);
    if (s.starlight < 800) refuelNow(e);
    if (!target.revealed) { flyTo(e, target.x, target.y, { arriveRadius: 240 }); scanNow(e); }
    plotCourseTo(e, target.id);
    surveyNow(e, target);
  }
  dockNow(e);
  guard = 0;
  while (guard < 2 && !e.endState) {
    guard++;
    const obs = nearestSystem(e.chart, s.x, s.y, (sys) => sys.siteKindId === 'observatory' && sys.charted);
    if (!obs) break;
    flyTo(e, obs.x + 230, obs.y, { arriveRadius: 24 });
    for (let i = 0; i < 24; i++) tickExpedition(e, 1 / 30, { brake: true });
    let scanGuard = 0;
    while (s.starlight >= 190 && scanGuard < 40 && !e.endState) { scanGuard++; scanNow(e); }
    if (s.starlight >= 100) scanNow(e);
    dockNow(e);
  }
  guard = 0;
  while (c.systemsCharted < STAR_SYSTEM_COUNT - 2 && guard < 8 && !e.endState) {
    guard++;
    const remaining = uncharted(e);
    let target = null;
    if (c.systemsCharted >= STAR_SYSTEM_COUNT - 3 && e.unbanked < 320000) {
      target = remaining
        .filter((sys) => sys.relicId !== null && sys.sector !== 7 && ownedInSet(e.ownedRelics, relicById(sys.relicId).setId) === 7)
        .sort((a, b) => a.sector - b.sector)[0] || null;
      if (!target) {
        target = remaining
          .filter((sys) => sys.relicId !== null && sys.sector !== 7 && noSetCompletion(e, sys))
          .sort((a, b) => a.sector - b.sector)[0] || null;
      }
    }
    if (!target && c.systemsCharted < STAR_SYSTEM_COUNT - 3) {
      const chartedSectors = new Set(e.chart.systems.filter((sys) => sys.charted).map((sys) => sys.sector));
      target = remaining
        .filter((sys) => sys.sector !== 7 && sys.relicId === null && chartedSectors.has(sys.sector))
        .sort((a, b) => a.sector - b.sector)[0] || null;
    }
    if (!target) {
      const zoneEdge = (sys) => Math.min(...e.hazards.map((z) => D(z, sys) - z.radius));
      const relicFallback = remaining
        .filter((sys) => sys.sector !== 7 && noSetCompletion(e, sys))
        .sort((a, b) => zoneEdge(b) - zoneEdge(a) || a.sector - b.sector);
      target = remaining.find((sys) => sys.sector !== 7 && sys.relicId === null) || relicFallback[0] || remaining[0];
    }
    if (!target) break;
    if (!target.revealed) { flyTo(e, target.x, target.y, { arriveRadius: 240 }); scanNow(e); }
    plotCourseTo(e, target.id);
    surveyNow(e, target);
    if (c.systemsCharted === STAR_SYSTEM_COUNT - 3) dockNow(e);
  }
  if (s.hull > 84) weatherExtraZone(e);
  if (s.hull > 78) weatherExtraZone(e);
  if (s.hull > 80) weatherHull(e, 74);
  guard = 0;
  while (e.sol < 92 && s.starlight > 700 && guard < 24 && !e.endState) {
    guard++;
    scanNow(e);
    if (guard % 3 === 0) {
      const remainingNow = uncharted(e);
      if (remainingNow.length > 0) plotCourseTo(e, remainingNow[remainingNow.length - 1].id);
    }
  }
  const remaining = uncharted(e).sort((a, b) => D(a, s) - D(b, s));
  const nearer = remaining[0], farther = remaining[remaining.length - 1];
  if (nearer) scanBurn(e, Math.max(800, Math.min(950, Math.round(800 + D(nearer, s) * 0.05))), 24);
  if (farther) plotCourseTo(e, farther.id);
  if (nearer) {
    e.avoidObservatories = true;
    const toShipX = s.x - nearer.x, toShipY = s.y - nearer.y, toShipLen = Math.hypot(toShipX, toShipY) || 1;
    const clampPoint = (x, y) => ({ x: Math.max(70, Math.min(4330, x)), y: Math.max(70, Math.min(1730, y)) });
    const approachPoint = clampPoint(nearer.x + (toShipX / toShipLen) * 430, nearer.y + (toShipY / toShipLen) * 430);
    flyTo(e, approachPoint.x, approachPoint.y, { arriveRadius: 30 });
    scanNow(e);
    thrustToward(e, nearer.x, nearer.y, 16, true, null);
  }
  if (!hazardWarningFor(e) && s.starlight > 620) {
    const zone = nearestZone(e, null);
    if (zone) {
      flyTo(e, zone.x, zone.y, { arriveRadius: zone.radius + 260 });
      if (nearer) thrustToward(e, nearer.x, nearer.y, 10, false, null);
    }
  }
  setScreen(e, 'chart');
  return e;
}
