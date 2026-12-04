// Staged screenshot scenes: each one plays the expedition honestly through
// the game's own functions — flying, scanning, surveying, banking — and
// freezes a late-game moment for the camera. Counters are read from the
// run, never assigned. One seed stages all four shots.
import { STAR_SYSTEM_COUNT } from './config.js';
import { nearestSystem } from './star-chart.js';
import { revealWithinRadius } from './scan-pulse.js';
import { blindZonesOf, hazardWarningFor } from './hazards.js';
import { ownedInSet, relicById } from './relics.js';

export function markShotReady() {
  window.__shotReady = true;
}

function freshMeta() {
  return { bestScore: 0, expeditionsCompleted: 0, metKinds: [], bestMedals: 0 };
}

function segmentClearOfObservatories(exp, x0, y0, x1, y1, margin) {
  const clearMargin = margin || 230;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lengthSq = dx * dx + dy * dy;
  for (const system of exp.chart.systems) {
    if (system.siteKindId !== 'observatory' || !system.charted) continue;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((system.x - x0) * dx + (system.y - y0) * dy) / lengthSq));
    const closestX = x0 + dx * t;
    const closestY = y0 + dy * t;
    if (Math.hypot(system.x - closestX, system.y - closestY) < clearMargin) return false;
  }
  return true;
}

function burnToStarlight(api, exp, targetStarlight) {
  let guard = 0;
  while (exp.ship.starlight > targetStarlight && guard < 10 && !exp.endState) {
    guard++;
    const candidates = exp.chart.systems
      .filter((system) => system.charted && system.siteKindId !== 'observatory')
      .sort((a, b) => Math.abs(Math.hypot(a.x - exp.ship.x, a.y - exp.ship.y) - 1200) - Math.abs(Math.hypot(b.x - exp.ship.x, b.y - exp.ship.y) - 1200));
    let far = null;
    for (const candidate of candidates) {
      if (Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y) < 900) continue;
      if (segmentClearOfObservatories(exp, exp.ship.x, exp.ship.y, candidate.x, candidate.y, 330)) {
        far = candidate;
        break;
      }
    }
    if (!far) break;
    api.flyTo(exp, far.x, far.y, { arriveRadius: 60, hullFloor: 40 });
  }
}

function surveyOrdinary(api, exp, preferSector) {
  if (!exp.stagingAvoid) exp.stagingAvoid = new Set();
  const pick = (sectorFilter) => nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
    !system.charted && system.relicId === null && system.siteKindId !== 'observatory' &&
    !exp.stagingAvoid.has(system.id) &&
    (sectorFilter === undefined || system.sector === sectorFilter));
  for (let attempt = 0; attempt < 4; attempt++) {
    let target = pick(preferSector);
    if (!target) target = pick(undefined);
    if (!target) return false;
    if (api.surveyNow(exp, target)) return true;
    exp.stagingAvoid.add(target.id);
  }
  return false;
}

function surveyUnmetOrdinary(api, exp) {
  if (!exp.stagingAvoid) exp.stagingAvoid = new Set();
  const target = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
    !system.charted && system.relicId === null && system.siteKindId !== 'observatory' &&
    !exp.metKinds.has(system.kindId) && !exp.stagingAvoid.has(system.id));
  if (!target) return false;
  if (api.surveyNow(exp, target)) return true;
  exp.stagingAvoid.add(target.id);
  return false;
}

function surveyShrineForHull(api, exp) {
  if (!exp.stagingAvoid) exp.stagingAvoid = new Set();
  for (let attempt = 0; attempt < 3; attempt++) {
    const shrine = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
      !system.charted && system.siteKindId === 'pilgrim-shrine' && !exp.stagingAvoid.has(system.id));
    if (!shrine) return false;
    if (api.surveyNow(exp, shrine)) return true;
    exp.stagingAvoid.add(shrine.id);
  }
  return false;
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
  const stageLog = (label) => {
    if (!exp.stagingLog) exp.stagingLog = [];
    exp.stagingLog.push(label + ' sys ' + exp.counters.systemsCharted + ' hull ' + Math.round(exp.ship.hull) + ' star ' + Math.round(exp.ship.starlight) + ' unb ' + exp.unbanked + ' end ' + (exp.endState ? exp.endState.kind : '-'));
  };
  api.playCasual(exp, { targetSystems: 52, bankThreshold: 240000, preferMetKinds: true });
  stageLog('casual52');
  api.dockNow(exp);
  stageLog('dock');
  let fragmentSeen = false;
  let guard = 0;
  while (exp.counters.systemsCharted < 57 && guard < 8) {
    guard++;
    if (!surveyOrdinary(api, exp)) break;
    if (exp.fragmentCallout) fragmentSeen = true;
  }
  stageLog('ordinary loop');
  guard = 0;
  while (exp.counters.systemsCharted < 59 && guard < 3) {
    guard++;
    if (exp.counters.relicsRecovered >= 32) break;
    const relicTarget = findRelicTarget(exp, 5);
    if (!relicTarget) break;
    if (!relicTarget.revealed) {
      api.flyTo(exp, relicTarget.x, relicTarget.y, { arriveRadius: 260 });
      api.scanNow(exp);
    }
    if (!api.surveyNow(exp, relicTarget)) break;
    if (exp.fragmentCallout) fragmentSeen = true;
    if (fragmentSeen && exp.unbanked >= 210000) break;
  }
  stageLog('relic loop');
  guard = 0;
  while (exp.counters.systemsCharted < 58 && guard < 6) {
    guard++;
    if (exp.ship.hull < 75) api.dockNow(exp);
    if (exp.unbanked > 420000) api.dockNow(exp);
    const candidates = exp.chart.systems
      .filter((system) => !system.charted && system.siteKindId !== 'observatory' && !(exp.stagingAvoid && exp.stagingAvoid.has(system.id)) &&
        (system.relicId === null || exp.counters.relicsRecovered < 33))
      .sort((a, b) => {
        const aMet = exp.metKinds.has(a.kindId) ? 1 : 0;
        const bMet = exp.metKinds.has(b.kindId) ? 1 : 0;
        if (aMet !== bMet) return aMet - bMet;
        const aRelic = a.relicId === null ? 0 : 1;
        const bRelic = b.relicId === null ? 0 : 1;
        if (aRelic !== bRelic) return aRelic - bRelic;
        return a.sector - b.sector;
      });
    if (candidates.length === 0) break;
    const target = candidates[0];
    if (!api.surveyNow(exp, target)) {
      if (!exp.stagingAvoid) exp.stagingAvoid = new Set();
      exp.stagingAvoid.add(target.id);
    }
  }
  guard = 0;
  while (exp.sol < 72 && exp.ship.starlight > 1450 && guard < 24) {
    guard++;
    api.scanNow(exp);
  }
  guard = 0;
  while (exp.ship.starlight > 1950 && guard < 16) {
    guard++;
    api.scanNow(exp);
  }
  stageLog('topup+solpad');
  for (let cycle = 0; cycle < 2; cycle++) {
    if (exp.ship.hull < 75) api.dockNow(exp);
    guard = 0;
    while (exp.unbanked < 215000 && guard < 3 && exp.counters.systemsCharted < 62) {
      guard++;
      if (exp.ship.hull < 75) api.dockNow(exp);
      if (exp.metKinds.size < 44) {
        const unmetRelic = exp.chart.systems
          .filter((system) => {
            if (system.charted || system.relicId === null || exp.metKinds.has(system.kindId)) return false;
            const info = relicById(system.relicId);
            return info && ownedInSet(exp.ownedRelics, info.setId) <= 5;
          })
          .sort((a, b) => a.sector - b.sector)[0];
        if (unmetRelic && api.surveyNow(exp, unmetRelic)) continue;
      }
      if (surveyUnmetOrdinary(api, exp)) continue;
      if (surveyOrdinary(api, exp)) continue;
      const relicCandidates = exp.chart.systems
        .filter((system) => {
          if (system.charted || system.relicId === null || system.sector < 4) return false;
          const info = relicById(system.relicId);
          return info && ownedInSet(exp.ownedRelics, info.setId) <= 5;
        })
        .sort((a, b) => a.sector - b.sector);
      if (relicCandidates.length === 0) break;
      if (!api.surveyNow(exp, relicCandidates[0])) break;
    }
    stageLog('repair cycle ' + cycle);
    if (exp.ship.hull >= 66) break;
  }
  if (exp.ship.hull > 90) weatherHull(api, exp, 80);
  if (exp.ship.hull < 68 && exp.ship.hull >= 55) surveyShrineForHull(api, exp);
  stageLog('weather+shrine');
  guard = 0;
  while (exp.ship.starlight > 1950 && guard < 16) {
    guard++;
    api.scanNow(exp);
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
    if (travel > 420) continue;
    const scored = scanSpotScore(api, exp, candidate);
    const adjusted = scored.score - travel / 400;
    if (!best || adjusted > best.adjusted) best = { spot: candidate, adjusted, scored };
  }
  return best;
}

export function stageCoverScan(api, seed) {
  const exp = stageCoverExpedition(api, seed);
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
  api.playCasual(exp, { targetSystems: 40, bankThreshold: 240000 });
  api.dockNow(exp);
  let closeUp = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => {
    if (system.charted || !system.revealed || system.relicId === null || system.sector < 3) return false;
    const info = relicById(system.relicId);
    return info && ownedInSet(exp.ownedRelics, info.setId) <= 5;
  });
  if (!closeUp) {
    closeUp = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
      !system.charted && system.revealed && system.relicId !== null && system.sector >= 3);
  }
  if (!closeUp) {
    closeUp = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => !system.charted && system.revealed);
  }
  if (closeUp) {
    api.surveyNow(exp, closeUp);
  }
  if (exp.unbanked < 160000) surveyOrdinary(api, exp);
  if (exp.ship.hull < 74 && exp.ship.hull >= 55) surveyShrineForHull(api, exp);
  if (exp.ship.hull < 55) {
    api.dockNow(exp);
    surveyOrdinary(api, exp);
    if (exp.unbanked < 160000) surveyOrdinary(api, exp);
  }
  if (exp.ship.starlight > 2000) {
    let burnGuard = 0;
    while (exp.ship.starlight > 1650 && burnGuard < 20 && !exp.endState) {
      burnGuard++;
      api.scanNow(exp);
    }
  }
  if (exp.ship.hull < 72 && exp.ship.hull >= 55) surveyShrineForHull(api, exp);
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

function weatherExtraZone(api, exp) {
  let zone = null;
  let best = Infinity;
  for (const candidate of exp.hazards) {
    if (candidate.weathered) continue;
    const dist = Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y);
    if (dist < best) {
      best = dist;
      zone = candidate;
    }
  }
  if (!zone) return;
  api.flyTo(exp, zone.x, zone.y, { arriveRadius: Math.round(zone.radius * 0.5) });
  for (let i = 0; i < 90 && !exp.endState; i++) {
    const dx = zone.x - exp.ship.x;
    const dy = zone.y - exp.ship.y;
    const len = Math.hypot(dx, dy) || 1;
    api.tickExpedition(exp, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: false });
  }
  api.flyTo(exp, zone.x + zone.radius + 300, zone.y, { arriveRadius: 60 });
}

function weatherHull(api, exp, targetHull) {
  let guard = 0;
  while (exp.ship.hull > targetHull && guard < 3 && !exp.endState) {
    guard++;
    let zone = null;
    let best = Infinity;
    for (const candidate of exp.hazards) {
      const kind = candidate.kindId;
      if (kind !== 'solar-flare' && kind !== 'debris-shoal' && kind !== 'comet-swarm' && kind !== 'ion-storm') continue;
      const dist = Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y);
      if (dist < best) {
        best = dist;
        zone = candidate;
      }
    }
    if (!zone) break;
    api.flyTo(exp, zone.x, zone.y, { arriveRadius: Math.round(zone.radius * 0.4) });
    for (let i = 0; i < 300 && exp.ship.hull > targetHull && !exp.endState; i++) {
      const dx = zone.x - exp.ship.x;
      const dy = zone.y - exp.ship.y;
      const len = Math.hypot(dx, dy) || 1;
      api.tickExpedition(exp, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: false });
    }
    api.flyTo(exp, zone.x + zone.radius + 260, zone.y, { arriveRadius: 60 });
  }
}

export function stageMeridianEndgame(api, seed) {
  const meta = freshMeta();
  for (let prior = 0; prior < 3; prior++) {
    const priorExp = api.startExpedition(seed, meta);
    api.playCasual(priorExp, { targetSystems: STAR_SYSTEM_COUNT, bankThreshold: 240000 });
  }
  const exp = api.startExpedition(seed, meta);
  const stageLog = (label) => {
    if (!exp.stagingLog) exp.stagingLog = [];
    exp.stagingLog.push(label + ' sys ' + exp.counters.systemsCharted + ' sol ' + exp.sol + ' star ' + Math.round(exp.ship.starlight) + ' hull ' + Math.round(exp.ship.hull) + ' unb ' + exp.unbanked + ' banked ' + exp.banked + ' pos ' + Math.round(exp.ship.x) + ',' + Math.round(exp.ship.y) + ' dockedAt ' + exp.dockedAt);
  };
  api.playCasual(exp, { targetSystems: 64, bankThreshold: 260000 });
  stageLog('after casual64');
  let guard = 0;
  while (exp.counters.systemsCharted < STAR_SYSTEM_COUNT - 4 && guard < 40 && !exp.endState) {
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
    api.plotCourseTo(exp, target.id);
    api.surveyNow(exp, target);
  }
  stageLog('after chartdown68');
  api.dockNow(exp);
  stageLog('after dock68');
  guard = 0;
  while (guard < 2 && !exp.endState) {
    guard++;
    const observatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory' && system.charted);
    if (!observatory) break;
    api.flyTo(exp, observatory.x + 230, observatory.y, { arriveRadius: 24 });
    for (let i = 0; i < 24; i++) api.tickExpedition(exp, 1 / 30, { brake: true });
    let scanGuard = 0;
    while (exp.ship.starlight >= 190 && scanGuard < 40 && !exp.endState) {
      scanGuard++;
      api.scanNow(exp);
    }
    if (exp.ship.starlight >= 100) {
      api.scanNow(exp);
    }
    api.dockNow(exp);
    stageLog('after nearstranding cycle ' + guard);
  }
  guard = 0;
  while (exp.counters.systemsCharted < STAR_SYSTEM_COUNT - 2 && guard < 8 && !exp.endState) {
    guard++;
    const remaining = exp.chart.systems.filter((system) => !system.charted);
    let target = null;
    const noSetCompletion = (system) => {
      if (system.relicId === null) return true;
      const info = relicById(system.relicId);
      return info && ownedInSet(exp.ownedRelics, info.setId) <= 5;
    };
    if (exp.counters.systemsCharted >= STAR_SYSTEM_COUNT - 3 && exp.unbanked < 320000) {
      const completing = remaining
        .filter((system) => {
          if (system.relicId === null || system.sector === 7) return false;
          const info = relicById(system.relicId);
          return info && ownedInSet(exp.ownedRelics, info.setId) === 7;
        })
        .sort((a, b) => a.sector - b.sector);
      target = completing[0] || null;
      if (!target) {
        const relicCandidates = remaining
          .filter((system) => system.relicId !== null && system.sector !== 7 && noSetCompletion(system))
          .sort((a, b) => a.sector - b.sector);
        target = relicCandidates[0] || null;
      }
    }
    if (!target && exp.counters.systemsCharted < STAR_SYSTEM_COUNT - 3) {
      const chartedSectors = new Set(exp.chart.systems.filter((system) => system.charted).map((system) => system.sector));
      const ordinaryCandidates = remaining
        .filter((system) => system.sector !== 7 && system.relicId === null && chartedSectors.has(system.sector))
        .sort((a, b) => a.sector - b.sector);
      target = ordinaryCandidates[0] || null;
    }
    if (!target) {
      const relicFallback = remaining
        .filter((system) => system.sector !== 7 && noSetCompletion(system))
        .sort((a, b) => {
          const aZone = Math.min(...exp.hazards.map((zone) => Math.hypot(zone.x - a.x, zone.y - a.y) - zone.radius));
          const bZone = Math.min(...exp.hazards.map((zone) => Math.hypot(zone.x - b.x, zone.y - b.y) - zone.radius));
          if (bZone !== aZone) return bZone - aZone;
          return a.sector - b.sector;
        });
      target = remaining.find((system) => system.sector !== 7 && system.relicId === null) || relicFallback[0] || remaining[0];
    }
    if (!target) break;
    if (!target.revealed) {
      api.flyTo(exp, target.x, target.y, { arriveRadius: 240 });
      api.scanNow(exp);
    }
    api.plotCourseTo(exp, target.id);
    api.surveyNow(exp, target);
    stageLog('after final survey ' + target.id);
    if (exp.counters.systemsCharted === STAR_SYSTEM_COUNT - 3) api.dockNow(exp);
  }
  if (exp.ship.hull > 84) weatherExtraZone(api, exp);
  if (exp.ship.hull > 78) weatherExtraZone(api, exp);
  if (exp.ship.hull > 80) weatherHull(api, exp, 74);
  stageLog('after weathering');
  guard = 0;
  while (exp.sol < 96 && exp.ship.starlight > 700 && guard < 24 && !exp.endState) {
    guard++;
    api.scanNow(exp);
    if (guard % 3 === 0) {
      const remainingNow = exp.chart.systems.filter((system) => !system.charted);
      if (remainingNow.length > 0) api.plotCourseTo(exp, remainingNow[remainingNow.length - 1].id);
    }
  }
  stageLog('after sol pad2');
  const remaining = exp.chart.systems.filter((system) => !system.charted);
  remaining.sort((a, b) => Math.hypot(a.x - exp.ship.x, a.y - exp.ship.y) - Math.hypot(b.x - exp.ship.x, b.y - exp.ship.y));
  const nearer = remaining[0];
  const farther = remaining[remaining.length - 1];
  if (nearer) {
    const approachDist = Math.hypot(nearer.x - exp.ship.x, nearer.y - exp.ship.y);
    const burnTarget = Math.max(1150, Math.min(1500, Math.round(1150 + approachDist * 0.1)));
    let burnGuard = 0;
    while (exp.ship.starlight > burnTarget && burnGuard < 24 && !exp.endState) {
      burnGuard++;
      api.scanNow(exp);
    }
  }
  if (farther) api.plotCourseTo(exp, farther.id);
  if (nearer) {
    exp.avoidObservatories = true;
    const toShipX = exp.ship.x - nearer.x;
    const toShipY = exp.ship.y - nearer.y;
    const toShipLen = Math.hypot(toShipX, toShipY) || 1;
    let approachPoint = null;
    for (let spoke = 0; spoke < 12 && !approachPoint; spoke++) {
      const angle = Math.atan2(toShipY, toShipX) + (spoke % 2 === 0 ? 1 : -1) * Math.ceil(spoke / 2) * 0.5;
      const candidate = {
        x: Math.max(70, Math.min(4330, nearer.x + Math.cos(angle) * 430)),
        y: Math.max(70, Math.min(1730, nearer.y + Math.sin(angle) * 430)),
      };
      if (segmentClearOfObservatories(exp, exp.ship.x, exp.ship.y, candidate.x, candidate.y, 330)) {
        approachPoint = candidate;
      }
    }
    if (!approachPoint) {
      approachPoint = {
        x: Math.max(70, Math.min(4330, nearer.x + (toShipX / toShipLen) * 430)),
        y: Math.max(70, Math.min(1730, nearer.y + (toShipY / toShipLen) * 430)),
      };
    }
    stageLog('approach point ' + Math.round(approachPoint.x) + ',' + Math.round(approachPoint.y) + ' nearer ' + nearer.id);
    let hopGuard = 0;
    while (Math.hypot(approachPoint.x - exp.ship.x, approachPoint.y - exp.ship.y) > 60 && hopGuard < 12 && !exp.endState) {
      hopGuard++;
      const dx = approachPoint.x - exp.ship.x;
      const dy = approachPoint.y - exp.ship.y;
      const dist = Math.hypot(dx, dy) || 1;
      const hop = {
        x: exp.ship.x + (dx / dist) * Math.min(300, dist),
        y: exp.ship.y + (dy / dist) * Math.min(300, dist),
      };
      const hopClear = segmentClearOfObservatories(exp, exp.ship.x, exp.ship.y, hop.x, hop.y, 330);
      stageLog('hop ' + hopGuard + ' clear ' + hopClear + ' to ' + Math.round(hop.x) + ',' + Math.round(hop.y));
      if (hopClear) {
        api.flyTo(exp, hop.x, hop.y, { arriveRadius: 40 });
      } else {
        api.flyTo(exp, approachPoint.x, approachPoint.y, { arriveRadius: 30 });
        break;
      }
      stageLog('hop ' + hopGuard + ' to ' + Math.round(hop.x) + ',' + Math.round(hop.y));
    }
    stageLog('after approach flight');
    api.scanNow(exp);
    stageLog('after approach scan');
    for (let i = 0; i < 16; i++) {
      const dx = nearer.x - exp.ship.x;
      const dy = nearer.y - exp.ship.y;
      const len = Math.hypot(dx, dy) || 1;
      api.tickExpedition(exp, 1 / 30, { thrustX: dx / len, thrustY: dy / len, boost: true });
    }
  }
  const warning = hazardWarningFor(exp);
  if (!warning && exp.ship.starlight > 620) {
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
