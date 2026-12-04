// Staged screenshot scenes: each one plays the expedition honestly through
// the game's own functions — flying, scanning, surveying, banking — and
// freezes a late-game moment for the camera. Counters are read from the
// run, never assigned. One seed stages all four shots.
import { STAR_SYSTEM_COUNT } from './config.js';
import { nearestSystem } from './star-chart.js';
import { revealWithinRadius } from './scan-pulse.js';
import { blindZonesOf, hazardWarningFor } from './hazards.js';

export function markShotReady() {
  window.__shotReady = true;
}

function freshMeta() {
  return { bestScore: 0, expeditionsCompleted: 0, metKinds: [], bestMedals: 0 };
}

function burnToStarlight(api, exp, targetStarlight) {
  let guard = 0;
  while (exp.ship.starlight > targetStarlight && guard < 14 && !exp.endState) {
    guard++;
    const far = exp.chart.systems
      .filter((system) => system.charted)
      .sort((a, b) => Math.hypot(b.x - exp.ship.x, b.y - exp.ship.y) - Math.hypot(a.x - exp.ship.x, a.y - exp.ship.y))[0];
    if (!far) break;
    api.flyTo(exp, far.x, far.y, { arriveRadius: 60 });
  }
}

function surveyOrdinary(api, exp, preferSector) {
  let target = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
    !system.charted && system.revealed && system.relicId === null &&
    (preferSector === undefined || system.sector === preferSector));
  if (!target) {
    api.scanNow(exp);
    target = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
      !system.charted && system.revealed && system.relicId === null);
  }
  if (!target) return false;
  api.surveyNow(exp, target);
  return true;
}

function findRelicTarget(exp, sectorIndex) {
  const candidates = exp.chart.systems.filter((system) =>
    !system.charted && system.relicId !== null && system.sector === sectorIndex);
  if (candidates.length > 0) return candidates[0];
  const anyDeep = exp.chart.systems.filter((system) =>
    !system.charted && system.relicId !== null && system.sector >= 4);
  return anyDeep[0] || null;
}

function stageCoverExpedition(api, seed) {
  const exp = api.startExpedition(seed, freshMeta());
  api.playCasual(exp, { targetSystems: 54, bankThreshold: 240000, preferMetKinds: true });
  api.dockNow(exp);
  const relicTarget = findRelicTarget(exp, 5);
  let fragmentSeen = false;
  let guard = 0;
  while (exp.unbanked < 100000 && guard < 4) {
    guard++;
    if (!surveyOrdinary(api, exp, 5)) break;
    if (exp.fragmentCallout) fragmentSeen = true;
  }
  if (relicTarget) {
    if (!relicTarget.revealed) {
      api.flyTo(exp, relicTarget.x, relicTarget.y, { arriveRadius: 260 });
      api.scanNow(exp);
    }
    api.surveyNow(exp, relicTarget);
    if (exp.fragmentCallout) fragmentSeen = true;
  }
  guard = 0;
  while (!fragmentSeen && guard < 3 && exp.counters.systemsCharted < 64) {
    guard++;
    if (!surveyOrdinary(api, exp)) break;
    if (exp.fragmentCallout) fragmentSeen = true;
  }
  return exp;
}

function scanSpotScore(api, exp, spot) {
  const blind = blindZonesOf(exp);
  const newly = revealWithinRadius(exp.chart, spot.x, spot.y, exp.bonuses.scanRadius, blind).length;
  let revealedNear = 0;
  let sitesNear = 0;
  for (const system of exp.chart.systems) {
    if (Math.hypot(system.x - spot.x, system.y - spot.y) <= exp.bonuses.scanRadius) {
      if (system.revealed) revealedNear++;
      if (system.siteKindId) sitesNear++;
    }
  }
  let nearestZoneDist = Infinity;
  let stormNear = false;
  for (const zone of exp.hazards) {
    const dist = Math.max(0, Math.hypot(zone.x - spot.x, zone.y - spot.y) - zone.radius);
    if (dist < nearestZoneDist) nearestZoneDist = dist;
    if (zone.kindId === 'ion-storm' && dist < 700) stormNear = true;
  }
  let fragmentNear = false;
  if (exp.fragmentCallout) {
    const target = exp.chart.systems[exp.fragmentCallout.systemId];
    fragmentNear = Math.hypot(target.x - spot.x, target.y - spot.y) < 520;
  }
  let score = 0;
  score += Math.min(newly, 7) * 3;
  if (newly >= 5) score += 10;
  score += Math.min(revealedNear, 8);
  score += Math.min(sitesNear, 4) * 1.5;
  if (nearestZoneDist < 900) score += 8;
  if (stormNear) score += 5;
  if (fragmentNear) score += 6;
  return { score, newly, revealedNear, sitesNear, nearestZoneDist };
}

function chooseScanSpot(api, exp) {
  const anchor = exp.lastSurveyedSystem || exp.chart.systems[exp.chart.homeSystemId];
  const candidates = [{ x: exp.ship.x, y: exp.ship.y }];
  for (let ring = 1; ring <= 3; ring++) {
    for (let spoke = 0; spoke < 8; spoke++) {
      const angle = (spoke / 8) * Math.PI * 2;
      candidates.push({
        x: anchor.x + Math.cos(angle) * ring * 260,
        y: anchor.y + Math.sin(angle) * ring * 260,
      });
    }
  }
  for (const system of exp.chart.systems) {
    if (!system.revealed && Math.hypot(system.x - anchor.x, system.y - anchor.y) < 1700) {
      candidates.push({ x: system.x, y: system.y });
    }
  }
  let best = null;
  for (const candidate of candidates) {
    const travel = Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y);
    if (travel > 1500) continue;
    const scored = scanSpotScore(api, exp, candidate);
    const adjusted = scored.score - travel / 400;
    if (!best || adjusted > best.adjusted) best = { spot: candidate, adjusted, scored };
  }
  return best;
}

export function stageCoverScan(api, seed) {
  const exp = stageCoverExpedition(api, seed);
  if (exp.ship.starlight > 2150) burnToStarlight(api, exp, 1900);
  const choice = chooseScanSpot(api, exp);
  if (choice) {
    api.flyTo(exp, choice.spot.x, choice.spot.y, { arriveRadius: 26 });
  }
  api.autopilotStep(exp, { scan: true });
  api.advanceScanTo(exp, 0.7);
  for (let i = 0; i < 11; i++) {
    api.tickExpedition(exp, 1 / 30, { thrustX: 0.7, thrustY: -0.4, boost: false });
  }
  api.setScreen(exp, 'chart');
  exp.stagingNote = 'cover scan spot newly=' + (choice ? choice.scored.newly : -1);
  return exp;
}

export function stageSurveyCloseUp(api, seed) {
  const exp = api.startExpedition(seed, freshMeta());
  api.playCasual(exp, { targetSystems: 43, bankThreshold: 240000 });
  api.dockNow(exp);
  surveyOrdinary(api, exp);
  let closeUp = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
    !system.charted && system.revealed && system.relicId !== null && system.sector >= 3);
  if (!closeUp) {
    closeUp = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => !system.charted && system.revealed);
  }
  if (closeUp) {
    api.surveyNow(exp, closeUp);
  }
  if (exp.ship.starlight > 2000) burnToStarlight(api, exp, 1650);
  api.advanceSeconds(exp, 0.4);
  api.setScreen(exp, 'survey');
  return exp;
}

export function stageAtlas(api, seed) {
  const exp = stageCoverExpedition(api, seed);
  api.advanceSeconds(exp, 0.3);
  api.setScreen(exp, 'atlas');
  return exp;
}

export function stageMeridianEndgame(api, seed) {
  const exp = api.startExpedition(seed, freshMeta());
  api.playCasual(exp, { targetSystems: 64, bankThreshold: 260000 });
  let guard = 0;
  while (exp.counters.systemsCharted < STAR_SYSTEM_COUNT - 2 && guard < 30 && !exp.endState) {
    guard++;
    const remaining = exp.chart.systems.filter((system) => !system.charted);
    const sectorSeven = remaining.filter((system) => system.sector === 7);
    let target = null;
    if (sectorSeven.length > 2) {
      target = sectorSeven[0];
    } else {
      target = remaining.find((system) => system.sector !== 7) || null;
    }
    if (!target) break;
    if (exp.unbanked > 520000) api.dockNow(exp);
    if (exp.ship.starlight < 800) api.refuelNow(exp);
    if (!target.revealed) {
      api.flyTo(exp, target.x, target.y, { arriveRadius: 240 });
      api.scanNow(exp);
    }
    api.surveyNow(exp, target);
  }
  const remaining = exp.chart.systems.filter((system) => !system.charted);
  remaining.sort((a, b) => Math.hypot(a.x - exp.ship.x, a.y - exp.ship.y) - Math.hypot(b.x - exp.ship.x, b.y - exp.ship.y));
  const nearer = remaining[0];
  const farther = remaining[remaining.length - 1];
  if (exp.ship.starlight > 880) burnToStarlight(api, exp, 680);
  if (farther) api.plotCourseTo(exp, farther.id);
  if (nearer) {
    api.flyTo(exp, nearer.x, nearer.y, { arriveRadius: 430 });
    api.scanNow(exp);
    for (let i = 0; i < 16; i++) {
      const dx = nearer.x - exp.ship.x;
      const dy = nearer.y - exp.ship.y;
      const len = Math.hypot(dx, dy) || 1;
      api.tickExpedition(exp, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: true });
    }
  }
  const warning = hazardWarningFor(exp);
  if (!warning) {
    let zone = null;
    let best = Infinity;
    for (const candidate of exp.hazards) {
      const dist = Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y);
      if (dist < best) {
        best = dist;
        zone = candidate;
      }
    }
    if (zone) {
      api.flyTo(exp, zone.x, zone.y, { arriveRadius: zone.radius + 260 });
      if (nearer) {
        for (let i = 0; i < 10; i++) {
          const dx = nearer.x - exp.ship.x;
          const dy = nearer.y - exp.ship.y;
          const len = Math.hypot(dx, dy) || 1;
          api.tickExpedition(exp, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: false });
        }
      }
    }
  }
  api.setScreen(exp, 'chart');
  return exp;
}
