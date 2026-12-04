// BRASS ORRERY boot and orchestration: owns the expedition object, wires
// the injected dependencies (seeded RNG, scoring, relics, medals) into the
// early modules, runs the fixed-step loop, and stages shot scenes last.
import { ALIGNMENT_DEADLINE_SOL, AUTOPILOT_STEP_SECONDS, CACHE_REFILL, DEFAULT_SEED, DOCK_RANGE, GARDEN_REFILL, HULL_MAX, RESCUE_HULL, RESCUE_STARLIGHT, SHRINE_REPAIR, SIM_STEP_SECONDS, STARLIGHT_CAP, STAR_SYSTEM_COUNT, STRANDED_SPEED_THRESHOLD } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { chartedInSector, generateStarChart, nearestSystem, sectorName, sectorOfPoint, siteKindById } from './star-chart.js';
import { castScanPulse, updateScanPulse } from './scan-pulse.js';
import { advanceSolClock, applySetBonus, completeSurvey, defaultBonuses, discoveryBurstFor, logDiscovery, surveySite, surveyTargetFor } from './survey-discoveries.js';
import { applyThrust, brakeToHold, burnStarlight, createShip, driftShip, shipSpeed, steerToward } from './orrery-ship.js';
import { blindZonesOf, hazardKindById, hazardWarningFor, placeHazardZones, revealHazardsInSector, updateHazards } from './hazards.js';
import { compareRoutes, plotCourse, routeFlightCost } from './route-planner.js';
import { applyRescue, bankPointsAtObservatory, formatScoreNumber as F, grandOrreryBonus, riskTierFor, scoreDiscovery, sectorCompletionBonus } from './score.js';
import { completedSets, ownedInSet, relicById, setProgressText } from './relics.js';
import { awardMedals, expeditionRankFor } from './medals.js';
import { drawLiveChartInset, drawStarChart, drawSurveyCloseUp } from './render-chart.js';
import { drawDiscoveryBurst, drawEndOverlay, drawHelpOverlay, drawHudFrame, drawNextUpgradePanel, drawPauseOverlay, drawScanChip, mainRegionFor } from './render-hud.js';
import { drawOrreryAssembly, drawRoutePanel, drawStarMap, drawWorldAtlas } from './render-atlas.js';
import { createSeededRandom, deriveSeed } from './rng.js';
import { aimPointFromMouse, clearClicks, clearPressed, consumePlotClick, consumePressed, createInput, isHeld, readThrustKeys } from './input.js';
import { clearExpedition, loadExpedition, loadMetaProgress, saveExpedition, saveMetaProgress } from './expedition-save.js';
import { markShotReady, stageAtlas, stageCoverScan, stageMeridianEndgame, stageSurveyCloseUp } from './shots.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearShip = (e, filter) => nearestSystem(e.chart, e.ship.x, e.ship.y, filter);
const note = (e, title, detail, kind) => logDiscovery(e, { title, detail, kind });
const isRefuelSite = (sys) => sys.siteKindId === 'observatory' || ((sys.siteKindId === 'cache' || sys.siteKindId === 'garden-anchor') && !sys.charted);

export function emptyCounters() {
  const counters = { deepSectorsReached: 1 };
  for (const key of ['systemsCharted', 'relicsRecovered', 'scansCast', 'hazardsWeathered', 'nearStrandings', 'pointsBanked', 'setsCompleted', 'surveysCompleted', 'cachesFound', 'hullRepairs', 'routesPlotted', 'discoveriesLogged', 'observatoryBanks', 'driftDistance', 'expeditionsCompleted']) counters[key] = 0;
  return counters;
}

export function startExpedition(seed, meta) {
  const random = createSeededRandom(seed), chart = generateStarChart(seed, random.fork('galaxy'));
  const home = chart.systems[chart.homeSystemId];
  const e = {
    seed, chart, hazards: placeHazardZones(chart, random.fork('hazards')), ship: createShip(home.x, home.y),
    counters: emptyCounters(), sol: 1, scansCastTotal: 0, banked: 0, unbanked: 0, lastScore: null,
    ownedRelics: new Set(), metKinds: new Set(), bonuses: defaultBonuses(), log: [], screen: 'chart',
    overlay: null, endState: null, confirmRestart: false, scan: null, scanCooldown: 0, survey: null,
    surveySystem: null, lastSurveyedSystem: null, burst: null, course: null, routeComparison: null,
    fragmentCallout: null, sectorsEntered: new Set([0]), dockedAt: null, lowStarlight: false,
    zeroStarlightTime: 0, starlightRefilledTotal: 0, medalCount: 0, medalKeys: new Set(), time: 0,
    camera: null, contextPrompt: 'SPACE — scan for systems', muted: false, meta: meta || loadMetaProgress(), saveTimer: 0,
  };
  e.counters.expeditionsCompleted = e.meta.expeditionsCompleted;
  note(e, 'Expedition begins', home.name + ' · SOL 1 · 2,400 starlight', 'start');
  refreshMedals(e); return e;
}

export function refreshMedals(e) {
  e.counters.driftDistance = Math.round(e.ship.driftDistance);
  const awarded = awardMedals(e.counters);
  e.medalCount = awarded.count;
  e.medalKeys = new Set(awarded.earned.map((m) => m.categoryId + ':' + m.tier));
  return awarded;
}

export function setScreen(e, screen) { e.screen = screen; return e.screen; }

export function cycleScreen(e) {
  e.screen = e.screen === 'chart' || e.screen === 'survey' ? 'starmap' : e.screen === 'starmap' ? 'atlas' : 'chart';
  return e.screen;
}

function applySiteOutcome(e, outcome) {
  const o = outcome.siteOutcome;
  if (!o) return;
  const sys = outcome.system, s = e.ship, siteName = () => siteKindById(sys.siteKindId).name;
  if (o.kind === 'refuel') {
    const gain = sys.siteKindId === 'cache' ? CACHE_REFILL : GARDEN_REFILL;
    e.starlightRefilledTotal += Math.min(STARLIGHT_CAP, s.starlight + gain) - s.starlight;
    s.starlight = Math.min(STARLIGHT_CAP, s.starlight + gain); e.counters.cachesFound++;
    note(e, siteName(), '+' + gain + ' starlight', 'refuel');
  } else if (o.kind === 'repair') {
    s.hull = Math.min(HULL_MAX, s.hull + SHRINE_REPAIR); e.counters.hullRepairs++;
    note(e, 'Pilgrim Shrine', 'hull +' + SHRINE_REPAIR, 'repair');
  } else if (o.kind === 'bank') dockAtObservatory(e, sys, true);
  else if (o.kind === 'info') {
    if (sys.siteKindId === 'signal-buoy') {
      const t = nearestSystem(e.chart, sys.x, sys.y, (other) => !other.revealed);
      if (t) { t.revealed = true; note(e, 'Signal Buoy', t.name + ' revealed', 'info'); }
    } else if (sys.siteKindId === 'rogue-moon') note(e, 'Rogue Moon', revealHazardsInSector(e, sys.sector) + ' hazards charted in sector', 'info');
    else if (sys.siteKindId === 'ancient-gate') {
      const sorted = e.chart.systems.filter((other) => !other.revealed).sort((a, b) => D(a, sys) - D(b, sys)).slice(0, 3);
      for (const t of sorted) t.revealed = true;
      note(e, 'Ancient Gate', sorted.length + ' systems remembered', 'info');
    }
  } else if (o.kind === 'gamble-loss') {
    if (o.hullDamage) s.hull = Math.max(0, s.hull - o.hullDamage);
    if (o.starlightLoss) burnStarlight(s, o.starlightLoss);
    note(e, siteName(), o.text, 'gamble');
  } else if (o.kind === 'gamble-win') note(e, siteName(), o.text, 'gamble');
}

export function dockAtObservatory(e, sys, fromSurvey) {
  const bankedNow = e.unbanked, s = e.ship;
  const meaningful = bankedNow > 0 || s.starlight < STARLIGHT_CAP - 30 || s.hull < HULL_MAX - 3;
  if (bankedNow > 0) bankPointsAtObservatory(e);
  if (s.hull < HULL_MAX - 3) e.counters.hullRepairs++;
  e.starlightRefilledTotal += STARLIGHT_CAP - s.starlight;
  s.starlight = STARLIGHT_CAP; s.hull = HULL_MAX; e.dockedAt = sys.id;
  if (meaningful) note(e, 'Observatory — ' + sys.name, 'banked ' + F(bankedNow) + ' · starlight full', 'bank');
  return bankedNow;
}

function applySurveyOutcome(e, outcome) {
  const sys = outcome.system, c = e.counters;
  let setCompleted = false, relicInfo = null;
  if (outcome.relicId !== null) {
    relicInfo = relicById(outcome.relicId);
    e.ownedRelics.add(outcome.relicId); c.relicsRecovered++;
    setCompleted = ownedInSet(e.ownedRelics, relicInfo.setId) === 8;
    if (setCompleted) applySetBonus(e, relicInfo.setId);
  }
  c.setsCompleted = completedSets(e.ownedRelics).length;
  const bonusValue = outcome.siteOutcome && outcome.siteOutcome.bonusValue ? outcome.siteOutcome.bonusValue : 0;
  const scored = scoreDiscovery({ system: sys, relicId: outcome.relicId, setCompleted, firstInSector: outcome.firstInSector, bonusValue, risk: riskTierFor(e, sys, hazardWarningFor(e)) });
  e.unbanked += scored.total; e.lastScore = scored;
  c.systemsCharted++; c.surveysCompleted++;
  e.metKinds.add(sys.kindId); e.lastSurveyedSystem = sys; e.surveySystem = sys;
  if (relicInfo) {
    note(e, 'Relic — ' + relicInfo.label, relicInfo.setName + ' ' + setProgressText(e.ownedRelics, relicInfo.setId) + ' · +' + F(scored.total), 'relic');
    if (setCompleted) note(e, relicInfo.setName + ' complete', relicInfo.bonusName + ': ' + relicInfo.bonusText, 'set');
  } else note(e, sys.name, outcome.kind.label + ' charted · +' + F(scored.total), 'survey');
  applySiteOutcome(e, outcome);
  if (outcome.fragment) {
    e.fragmentCallout = { systemId: outcome.fragment.systemId, distance: outcome.fragment.distance, t: 0 };
    note(e, 'Chart fragment', e.chart.systems[outcome.fragment.systemId].name + ' revealed · ' + outcome.fragment.distance + ' px', 'fragment');
  }
  if (chartedInSector(e.chart, sys.sector) === 9) {
    const bonus = sectorCompletionBonus(sys.sector);
    e.banked += bonus; c.pointsBanked += bonus;
    note(e, sectorName(sys.sector) + ' complete', '+' + F(bonus) + ' banked', 'sector');
  }
  advanceSolClock(e, 'survey');
  e.burst = discoveryBurstFor(outcome, scored, relicInfo ? relicInfo.label : null, relicInfo ? setProgressText(e.ownedRelics, relicInfo.setId) : null);
  e.burst.t = 0;
  refreshMedals(e); return scored;
}

export function completeExpedition(e, kind) {
  if (e.endState) return e.endState;
  if (kind === 'victory') {
    e.banked += e.unbanked + grandOrreryBonus();
    e.counters.pointsBanked += e.unbanked + grandOrreryBonus();
    e.unbanked = 0;
    e.meta.bestScore = Math.max(e.meta.bestScore, e.banked);
    e.meta.bestMedals = Math.max(e.meta.bestMedals, e.medalCount);
    for (const kindId of e.metKinds) if (!e.meta.metKinds.includes(kindId)) e.meta.metKinds.push(kindId);
    note(e, 'Grand Orrery assembled', '72/72 systems · score ' + F(e.banked), 'victory');
  }
  if (kind === 'victory' || kind === 'alignment') {
    e.meta.expeditionsCompleted++;
    e.counters.expeditionsCompleted = e.meta.expeditionsCompleted;
    saveMetaProgress(e.meta);
  }
  e.endState = { kind }; e.confirmRestart = false;
  refreshMedals(e); return e.endState;
}

export function acceptRescue(e) {
  if (!e.endState) return null;
  const wrecked = e.endState.kind === 'wrecked';
  if (e.endState.kind !== 'stranded' && !wrecked) return null;
  const result = applyRescue(e, wrecked);
  const obs = nearShip(e, (sys) => sys.siteKindId === 'observatory');
  if (obs) { e.ship.x = obs.x; e.ship.y = obs.y; obs.revealed = true; }
  e.ship.vx = 0; e.ship.vy = 0; e.ship.starlight = RESCUE_STARLIGHT;
  if (wrecked) e.ship.hull = RESCUE_HULL;
  e.endState = null; e.screen = 'chart';
  note(e, 'Rescue tow', '−' + F(result.loss) + ' banked · unbanked lost', 'rescue');
  refreshMedals(e); return result;
}

function driftCanReachRefuel(e) {
  let x = e.ship.x, y = e.ship.y, vx = e.ship.vx, vy = e.ship.vy;
  const dt = 0.25;
  for (let step = 0; step < 240; step++) {
    for (const z of e.hazards) {
      if (Math.hypot(z.x - x, z.y - y) > z.radius) continue;
      if (z.kindId === 'gravity-reef') {
        const dx = z.x - x, dy = z.y - y, dist = Math.max(40, Math.hypot(dx, dy));
        vx += (dx / dist) * 34 * dt; vy += (dy / dist) * 34 * dt;
      } else if (z.kindId === 'the-stillness') { const k = Math.max(0, 1 - dt * 1.9); vx *= k; vy *= k; }
      else if (z.kindId === 'hull-leeches') { const k = Math.max(0, 1 - dt * 0.85); vx *= k; vy *= k; }
    }
    x += vx * dt; y += vy * dt;
    if (x < 24 || x > 4376) vx = 0;
    if (y < 24 || y > 1776) vy = 0;
    x = Math.max(24, Math.min(4376, x)); y = Math.max(24, Math.min(1776, y));
    if (Math.hypot(vx, vy) < 30) { vx *= Math.max(0, 1 - dt * 0.9); vy *= Math.max(0, 1 - dt * 0.9); }
    const refuel = nearestSystem(e.chart, x, y, isRefuelSite);
    if (refuel && Math.hypot(refuel.x - x, refuel.y - y) <= DOCK_RANGE) return true;
    if (Math.hypot(vx, vy) < 1.5) break;
  }
  return false;
}

function updateContextPrompt(e) {
  if (e.endState) { e.contextPrompt = e.endState.kind === 'victory' ? 'The Grand Orrery turns. R — new expedition' : 'ENTER — rescue · R — restart'; return; }
  if (e.survey) {
    const t = e.chart.systems[e.survey.systemId];
    e.contextPrompt = e.survey.paused ? 'Survey paused — hold E in range' : 'SURVEYING ' + t.name + '…';
    return;
  }
  const t = surveyTargetFor(e);
  if (t) { e.contextPrompt = 'HOLD E — SURVEY ' + t.name; return; }
  if (e.ship.starlight < 400) { e.contextPrompt = 'STARLIGHT LOW — reach a cache or observatory'; return; }
  e.contextPrompt = e.chart.systems.some((sys) => sys.revealed && !sys.charted) ? 'Fly to a revealed system · SPACE scans further' : 'SPACE — scan for systems';
}

export function tickExpedition(e, dt, controls) {
  const input = controls || {}, s = e.ship, c = e.counters;
  e.time += dt;
  if (e.endState) { updateContextPrompt(e); return e; }
  if (input.scan) {
    const outcome = castScanPulse(e, blindZonesOf(e));
    if (outcome.cast) {
      c.scansCast++; advanceSolClock(e, 'scan');
      for (const z of e.hazards) if (Math.hypot(z.x - s.x, z.y - s.y) <= e.scan.radius + z.radius * 0.4) z.revealed = true;
      playBlip(e, 880, 0.12);
    }
  }
  updateScanPulse(e, dt);
  const tx = input.thrustX || 0, ty = input.thrustY || 0;
  if (input.brake) brakeToHold(s, dt);
  else if (tx !== 0 || ty !== 0) applyThrust(s, tx, ty, dt, { boost: input.boost, burnFactor: e.bonuses.thrustBurnFactor });
  else { s.thrusting = false; s.braking = false; }
  driftShip(s, dt);
  const he = updateHazards(e, dt);
  if (he.weatheredNow.length > 0) {
    c.hazardsWeathered += he.weatheredNow.length;
    for (const z of he.weatheredNow) note(e, 'Weathered ' + z.kindId.replace(/-/g, ' '), 'hazard cleared', 'hazard');
  }
  if (he.lureSprung) note(e, 'Pirate beacon!', 'false cache — 150 starlight taken', 'hazard');
  const sector = sectorOfPoint(s.x, s.y);
  if (!e.sectorsEntered.has(sector)) {
    e.sectorsEntered.add(sector);
    c.deepSectorsReached = Math.max(c.deepSectorsReached, sector + 1);
    advanceSolClock(e, 'sector');
    note(e, 'Entered ' + sectorName(sector), 'SOL ' + e.sol, 'sector');
  }
  const obs = nearShip(e, (sys) => sys.siteKindId === 'observatory' && sys.charted);
  if (obs && D(obs, s) <= DOCK_RANGE) {
    if (e.dockedAt !== obs.id || e.unbanked > 0 || s.starlight < STARLIGHT_CAP || s.hull < HULL_MAX) { dockAtObservatory(e, obs, false); playBlip(e, 660, 0.15); }
  } else e.dockedAt = null;
  if (s.starlight < 100) e.lowStarlight = true;
  if (e.lowStarlight && s.starlight >= 100) { c.nearStrandings++; e.lowStarlight = false; }
  e.zeroStarlightTime = s.starlight <= 0 ? e.zeroStarlightTime + dt : 0;
  const target = surveyTargetFor(e);
  if (input.surveyHeld && target) {
    e.surveySystem = target;
    if (surveySite(e, target, dt, true, he.damaged).complete) {
      applySurveyOutcome(e, completeSurvey(e, target, createSeededRandom(deriveSeed(e.seed, 'survey-' + c.surveysCompleted))));
      playBlip(e, 990, 0.18);
    }
  } else if (e.survey) surveySite(e, e.chart.systems[e.survey.systemId], dt, false, he.damaged);
  if (e.survey && e.survey.progress > 0) e.screen = 'survey';
  else if (e.screen === 'survey' && !e.burst) e.screen = 'chart';
  if (e.burst) { e.burst.t += dt; if (e.burst.t > 8) e.burst = null; }
  if (e.fragmentCallout) { e.fragmentCallout.t += dt; if (e.fragmentCallout.t > 12) e.fragmentCallout = null; }
  if (c.systemsCharted >= STAR_SYSTEM_COUNT) completeExpedition(e, 'victory');
  else if (s.hull <= 0) completeExpedition(e, 'wrecked');
  else if (e.sol >= ALIGNMENT_DEADLINE_SOL) completeExpedition(e, 'alignment');
  else if (s.starlight <= 0 && ((shipSpeed(s) < STRANDED_SPEED_THRESHOLD && !driftCanReachRefuel(e)) || e.zeroStarlightTime > 20)) completeExpedition(e, 'stranded');
  refreshMedals(e); updateContextPrompt(e);
  return e;
}

export function drawFrame(ctx, e) {
  const region = mainRegionFor(e);
  ctx.fillStyle = '#e9d9b4'; ctx.fillRect(0, 0, 1280, 720);
  if (e.screen === 'starmap') drawStarMap(ctx, e, region);
  else if (e.screen === 'atlas') drawWorldAtlas(ctx, e, region);
  else if (e.screen === 'survey') {
    drawSurveyCloseUp(ctx, e, region);
    drawLiveChartInset(ctx, e, region.x + region.w - 376, region.y + 12, 360, 220);
    drawNextUpgradePanel(ctx, e, region.x + region.w - 376, region.y + 244, 360);
    const surveySys = e.surveySystem || e.lastSurveyedSystem;
    if (surveySys && e.lastScore && e.lastScore.systemId === surveySys.id) {
      ctx.font = '700 22px system-ui, sans-serif'; ctx.fillStyle = '#2e2620'; ctx.textAlign = 'left';
      ctx.fillText(e.lastScore.mathText, region.x + region.w - 376, region.y + 342);
    }
  } else {
    e.camera = drawStarChart(ctx, e, region);
    drawScanChip(ctx, e, region);
    if (e.routeComparison) {
      drawRoutePanel(ctx, e, region.x + region.w - 452, region.y + 12, 436);
      drawNextUpgradePanel(ctx, e, region.x + region.w - 452, region.y + 188, 436);
    }
    if (sectorOfPoint(e.ship.x, e.ship.y) === 7) drawOrreryAssembly(ctx, e, region.x + 12, region.y + 12, 430, 150);
  }
  if (e.screen === 'chart' || e.screen === 'survey') drawDiscoveryBurst(ctx, e, region);
  drawHudFrame(ctx, e);
  if (e.overlay === 'pause') drawPauseOverlay(ctx, e);
  if (e.overlay === 'help') drawHelpOverlay(ctx, e);
  if (e.endState) drawEndOverlay(ctx, e);
}

let audioContext = null;
export function playBlip(e, frequency, seconds) {
  if (e.muted || typeof window === 'undefined' || !audioContext) return;
  try {
    const osc = audioContext.createOscillator(), gain = audioContext.createGain();
    osc.frequency.value = frequency; osc.type = 'sine';
    gain.gain.setValueAtTime(0.08, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + seconds);
    osc.connect(gain); gain.connect(audioContext.destination);
    osc.start(); osc.stop(audioContext.currentTime + seconds);
  } catch { /* Audio is decoration; silence is always acceptable. */ }
}

export function ensureAudio() {
  if (audioContext || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) audioContext = new AudioCtor();
  } catch { audioContext = null; }
}

export function autopilotStep(e, options) {
  const o = options || {};
  if (o.flyTarget) steerToward(e.ship, o.flyTarget.x, o.flyTarget.y, AUTOPILOT_STEP_SECONDS, { boost: o.boost, burnFactor: e.bonuses.thrustBurnFactor, arriveRadius: o.arriveRadius });
  tickExpedition(e, AUTOPILOT_STEP_SECONDS, { scan: Boolean(o.scan), surveyHeld: Boolean(o.surveyHeld) });
}

export function flyTo(e, x, y, options) {
  const o = options || {}, s = e.ship;
  const arriveRadius = o.arriveRadius || 40, maxSteps = o.maxSteps || 1500, hullFloor = o.hullFloor || 0;
  const waypoints = routeWaypoints(e, x, y);
  let steps = 0;
  for (const wp of waypoints) {
    let bestDist = D(wp, s), stallSteps = 0;
    while (steps < maxSteps) {
      const dist = D(wp, s), finalLeg = wp === waypoints[waypoints.length - 1];
      if (finalLeg && dist <= arriveRadius && shipSpeed(s) < 40) break;
      if (!finalLeg && dist <= 70) break;
      if (e.endState) break;
      if (hullFloor > 0 && s.hull < hullFloor) return false;
      if (s.starlight < 150 && dist > 260) return false;
      if (dist < bestDist - 24) { bestDist = dist; stallSteps = 0; }
      else { stallSteps++; if (stallSteps > 270) return false; }
      autopilotStep(e, { flyTarget: wp, arriveRadius: finalLeg ? arriveRadius : 70, boost: o.boost });
      steps++;
    }
  }
  return Math.hypot(x - s.x, y - s.y) <= arriveRadius + 30;
}

export function routeWaypoints(e, x, y) {
  // Direct flight is the norm — thrust overcomes reef pull and drag. Only
  // the meridian endgame asks for observatory avoidance, so its final
  // approach never docks and refills by accident.
  if (!e.avoidObservatories) return [{ x, y }];
  const zones = [];
  for (const sys of e.chart.systems) if (sys.siteKindId === 'observatory' && sys.charted) zones.push({ x: sys.x, y: sys.y, radius: 260 });
  const points = [{ x: e.ship.x, y: e.ship.y }, { x, y }];
  for (let pass = 0; pass < 3; pass++) {
    let inserted = false;
    for (let i = 0; i < points.length - 1 && !inserted; i++) {
      const from = points[i], to = points[i + 1];
      const dx = to.x - from.x, dy = to.y - from.y, lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;
      for (const z of zones) {
        const t = Math.max(0, Math.min(1, ((z.x - from.x) * dx + (z.y - from.y) * dy) / lenSq));
        if (Math.hypot(z.x - (from.x + dx * t), z.y - (from.y + dy * t)) < z.radius + 110 && t > 0.08 && t < 0.92) {
          const len = Math.sqrt(lenSq), off = z.radius + 300;
          let side = ((z.x - from.x) * dy - (z.y - from.y) * dx) > 0 ? -1 : 1;
          const inside = (p) => zones.some((other) => D(other, p) < other.radius + 30);
          const makeWp = () => ({ x: z.x + (-dy / len) * side * off, y: z.y + (dx / len) * side * off });
          let wp = makeWp();
          if (inside(wp)) { side = -side; wp = makeWp(); }
          points.splice(i + 1, 0, wp);
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) break;
  }
  return points.slice(1);
}

export function surveyApproachPoints(e, sys) {
  const scored = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const cand = { x: sys.x + Math.cos(angle) * 78, y: sys.y + Math.sin(angle) * 78 };
    let score = -D(cand, e.ship) * 0.02;
    for (const z of e.hazards) {
      const dist = D(z, cand), kind = hazardKindById(z.kindId);
      if (kind && kind.hullPerSecond > 0) score -= dist < z.radius ? 1000 : dist < z.radius + 25 ? 150 : 0;
      else if ((z.kindId === 'gravity-reef' || z.kindId === 'the-stillness' || z.kindId === 'hull-leeches') && dist < z.radius) score -= 80;
    }
    scored.push({ x: cand.x, y: cand.y, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function scanNow(e) {
  autopilotStep(e, { scan: true });
  for (let i = 0; i < 45; i++) autopilotStep(e, {});
  return e.scan;
}

export function surveyNow(e, sys) {
  if (!sys.revealed) {
    flyTo(e, sys.x, sys.y, { arriveRadius: 300, hullFloor: 30 }); scanNow(e);
    if (!sys.revealed) { flyTo(e, sys.x, sys.y, { arriveRadius: 60, hullFloor: 30 }); scanNow(e); }
    if (!sys.revealed) return false;
  }
  const approaches = surveyApproachPoints(e, sys);
  let ai = 0, ap = approaches[0];
  const ss = e.ship.starlight;
  flyTo(e, ap.x, ap.y, { arriveRadius: 20, hullFloor: 30 });
  let guard = 0, stalled = 0, lastProgress = -1;
  while (!sys.charted && guard < 2600 && !e.endState) {
    if (e.ship.hull < 50 || ss - e.ship.starlight > 380) return false;
    if (guard % 60 === 59) {
      const w = hazardWarningFor(e);
      if (w && w.inside && w.kind.hullPerSecond > 0) flyTo(e, ap.x, ap.y, { arriveRadius: 20, hullFloor: 30 });
    }
    autopilotStep(e, { surveyHeld: true, flyTarget: ap, arriveRadius: 8 });
    const progress = e.survey && e.survey.systemId === sys.id ? e.survey.progress : 0;
    if (progress > lastProgress + 0.001) { lastProgress = progress; stalled = 0; }
    else if (++stalled > 110 && ai < approaches.length - 1) {
      ai++; ap = approaches[ai];
      flyTo(e, ap.x, ap.y, { arriveRadius: 20, hullFloor: 30 });
      stalled = 0; lastProgress = -1;
    }
    guard++;
  }
  return sys.charted;
}

export function dockNow(e) {
  const chartedObs = nearShip(e, (sys) => sys.siteKindId === 'observatory' && sys.charted);
  const anyObs = nearShip(e, (sys) => sys.siteKindId === 'observatory');
  const cand = chartedObs && anyObs && chartedObs.id !== anyObs.id
    ? (D(chartedObs, e.ship) < D(anyObs, e.ship) + 1600 ? [chartedObs, anyObs] : [anyObs, chartedObs])
    : anyObs ? [anyObs] : [];
  for (const obs of cand) {
    if (!obs.charted) surveyNow(e, obs);
    if (!obs.charted) continue;
    flyTo(e, obs.x, obs.y, { arriveRadius: 30 });
    for (let i = 0; i < 10 && e.dockedAt !== obs.id; i++) autopilotStep(e, {});
    if (e.dockedAt === obs.id) return true;
  }
  return false;
}

export function refuelNow(e) {
  const refuel = nearShip(e, isRefuelSite);
  if (!refuel) return false;
  if (refuel.siteKindId === 'observatory') return dockNow(e);
  if (surveyNow(e, refuel)) return true;
  return dockNow(e);
}

export function readCounters(e) {
  refreshMedals(e);
  const rank = expeditionRankFor(e), c = e.counters;
  return {
    systems: c.systemsCharted, sol: e.sol, starlight: Math.round(e.ship.starlight), hull: Math.round(e.ship.hull),
    relics: c.relicsRecovered, medals: e.medalCount, metKinds: e.metKinds.size, banked: e.banked, unbanked: e.unbanked,
    rankIndex: rank.index, rankName: rank.name, scans: c.scansCast, sector: sectorOfPoint(e.ship.x, e.ship.y),
    endState: e.endState ? e.endState.kind : null,
  };
}

// The casual policy the autopilot proves the game with: scan each cluster,
// survey the nearest revealed system, refuel at the nearest cache or
// observatory, bank before the pile grows dangerous.
export function playCasual(e, options) {
  const o = options || {}, s = e.ship, c = e.counters;
  const targetSystems = o.targetSystems || STAR_SYSTEM_COUNT, allowRefuel = o.allowRefuel !== false;
  const bankAt = o.bankThreshold || 240000, refuelAt = o.refuelThreshold || 1100;
  const avoid = new Map();
  const isAvoided = (sys) => avoid.has(sys.id) && c.systemsCharted < avoid.get(sys.id) + 3;
  const pick = (extra) => nearShip(e, (sys) => sys.revealed && !sys.charted && !isAvoided(sys) &&
    (allowRefuel || !isRefuelSite(sys)) && (!extra || extra(sys)) &&
    (!o.spareSectorCompletion || sys.sector < 2 || chartedInSector(e.chart, sys.sector) < 8));
  let guard = 0, lastSystems = -1;
  while (c.systemsCharted < targetSystems && !e.endState && guard < 240) {
    if (c.systemsCharted !== lastSystems) { lastSystems = c.systemsCharted; guard = 0; }
    guard++;
    if (!allowRefuel && s.starlight < 220) {
      for (let attempt = 0; attempt < 8 && !e.endState && s.starlight > 0; attempt++) {
        const goal = nearShip(e, (sys) => !sys.charted && !isRefuelSite(sys));
        if (!goal) break;
        surveyNow(e, goal);
      }
      let burnSteps = 0;
      while (!e.endState && s.starlight > 0 && burnSteps < 2400) {
        const farthest = e.chart.systems.filter((sys) => !sys.charted).sort((a, b) => D(b, s) - D(a, s))[0];
        if (!farthest) break;
        autopilotStep(e, { flyTarget: { x: farthest.x, y: farthest.y }, boost: true });
        burnSteps++;
      }
      for (let step = 0; step < 750 && !e.endState; step++) autopilotStep(e, {});
      break;
    }
    if (allowRefuel && s.hull < 70 && dockNow(e)) continue;
    if (allowRefuel && s.starlight < refuelAt && refuelNow(e)) continue;
    if (allowRefuel && e.unbanked > bankAt && dockNow(e)) continue;
    if (s.hull < (allowRefuel ? 55 : 68)) {
      const shrine = nearShip(e, (sys) => sys.siteKindId === 'pilgrim-shrine' && !sys.charted && !isAvoided(sys));
      if (shrine) { if (surveyNow(e, shrine)) continue; avoid.set(shrine.id, c.systemsCharted); }
      else if (allowRefuel) { dockNow(e); continue; }
    }
    let target = pick((sys) => e.hazards.every((z) => D(z, sys) > z.radius + 30));
    if (!target) target = pick(null);
    if (!target && avoid.size > 0) { avoid.clear(); target = pick(null); }
    if (o.preferMetKinds && target) {
      const metTarget = pick((sys) => e.metKinds.has(sys.kindId));
      if (metTarget) target = metTarget;
    }
    if (!target) {
      scanNow(e); target = pick(null);
      if (!target) {
        const unrevealed = nearShip(e, (sys) => !sys.revealed && !isAvoided(sys));
        if (!unrevealed) break;
        flyTo(e, unrevealed.x, unrevealed.y, { arriveRadius: 60 }); scanNow(e);
        if (!unrevealed.revealed) avoid.set(unrevealed.id, c.systemsCharted);
        continue;
      }
    }
    plotCourse(e, target.x, target.y);
    if (!surveyNow(e, target) && !e.endState) { avoid.set(target.id, c.systemsCharted); if (allowRefuel) dockNow(e); }
  }
  return readCounters(e);
}

function autopilotAssert(condition, message) { if (!condition) throw new Error(message); }

export function runAutopilot(seed) {
  const results = [], A = autopilotAssert;
  const meta = { bestScore: 0, expeditionsCompleted: 0, metKinds: [], bestMedals: 0 };
  let e = startExpedition(seed, meta), firstTarget = null;
  const steps = [
    ['launch', () => {
      A(e.chart.systems.length === 72 && e.ship.starlight === 2400 && e.sol === 1, 'launch state');
      return '72 systems, 2400 starlight, SOL 1';
    }],
    ['scan', () => {
      scanNow(e);
      A(Math.round(e.ship.starlight) === 2310, 'starlight ' + e.ship.starlight);
      A(e.scan && e.scan.revealedCount >= 3, 'revealed ' + (e.scan && e.scan.revealedCount));
      return e.scan.revealedCount + ' systems revealed, −90 starlight';
    }],
    ['fly', () => {
      firstTarget = nearShip(e, (sys) => sys.revealed && !sys.charted && sys.id !== e.chart.homeSystemId && sys.siteKindId !== 'observatory');
      A(firstTarget, 'no target');
      const sb = e.ship.starlight, driftBefore = e.ship.driftDistance;
      flyTo(e, firstTarget.x, firstTarget.y, { arriveRadius: 34 });
      A(D(firstTarget, e.ship) <= 110 && e.ship.starlight < sb && e.ship.driftDistance > driftBefore, 'flight failed');
      return 'arrived at ' + firstTarget.name + ', spent ' + Math.round(sb - e.ship.starlight);
    }],
    ['survey', () => {
      const solBefore = e.sol;
      surveyNow(e, firstTarget);
      A(e.counters.systemsCharted === 1 && e.log.length >= 2 && e.unbanked > 0, 'survey failed');
      A(e.lastScore && e.lastScore.total === e.lastScore.value * e.lastScore.depth * e.lastScore.risk, 'math mismatch');
      A(e.sol > solBefore, 'SOL stuck');
      return 'charted 1/72, unbanked ' + F(e.unbanked) + ', SOL ' + e.sol;
    }],
    ['refuel-bank', () => {
      const sb = e.ship.starlight;
      dockNow(e);
      A(e.ship.starlight > sb && e.unbanked === 0 && e.banked > 0, 'banking failed');
      return 'banked ' + F(e.banked) + ', starlight ' + Math.round(e.ship.starlight);
    }],
    ['sector-jump', () => {
      const solBefore = e.sol, scansBefore = e.scansCastTotal, surveysBefore = e.counters.surveysCompleted;
      const goal = nearShip(e, (sys) => sys.sector === 1);
      A(goal, 'no sector II system');
      const comparison = compareRoutes(e, goal.id);
      A(comparison, 'no route comparison');
      const predicted = comparison.routeB.cost;
      const sb = e.ship.starlight, refilledBefore = e.starlightRefilledTotal;
      scanNow(e);
      flyTo(e, goal.x, goal.y, { arriveRadius: 40 });
      const burned = sb + (e.starlightRefilledTotal - refilledBefore) - e.ship.starlight;
      A(sectorOfPoint(e.ship.x, e.ship.y) >= 1, 'sector stuck');
      const sectorSol = e.sol - solBefore - (e.counters.surveysCompleted - surveysBefore) - Math.floor(e.scansCastTotal / 3) + Math.floor(scansBefore / 3);
      A(sectorSol >= 1, 'sector SOL missing');
      const ratio = burned / predicted;
      A(ratio > 0.82 && ratio < 1.22, 'route cost off: predicted ' + predicted + ' burned ' + Math.round(burned));
      return 'Sector II reached, predicted ' + predicted + ' burned ' + Math.round(burned);
    }],
    ['hazard', () => {
      let nz = null, nd = Infinity;
      for (const z of e.hazards) { const dist = D(z, e.ship); if (dist < nd) { nd = dist; nz = z; } }
      flyTo(e, nz.x, nz.y, { arriveRadius: 60 });
      const w = hazardWarningFor(e);
      A(w && w.distance >= 0, 'banner inactive');
      const hb = e.ship.hull, sb = e.ship.starlight, vb = shipSpeed(e.ship);
      for (let i = 0; i < 60; i++) autopilotStep(e, {});
      A(e.ship.hull < hb || e.ship.starlight < sb || shipSpeed(e.ship) < vb || nz.revealed, 'no effect');
      const home = e.chart.systems[e.chart.homeSystemId];
      flyTo(e, home.x, home.y, { arriveRadius: 200 });
      return w.kind.name + ' banner at ' + w.distance + ' px, effect applied';
    }],
    ['stranding-rescue', () => {
      const spot = e.chart.systems.filter((sys) => sys.sector >= 5)
        .sort((a, b) => { const ra = nearestSystem(e.chart, a.x, a.y, isRefuelSite), rb = nearestSystem(e.chart, b.x, b.y, isRefuelSite); return (rb ? D(rb, b) : 9999) - (ra ? D(ra, a) : 9999); })[0];
      flyTo(e, spot.x, spot.y, { arriveRadius: 60 });
      burnStarlight(e.ship, e.ship.starlight);
      for (let i = 0; i < 600 && !e.endState; i++) autopilotStep(e, {});
      A(e.endState && e.endState.kind === 'stranded', 'not stranded: ' + (e.endState && e.endState.kind));
      acceptRescue(e);
      const obs = nearShip(e, (sys) => sys.siteKindId === 'observatory');
      A(D(obs, e.ship) < 5 && e.unbanked === 0 && e.ship.starlight === RESCUE_STARLIGHT, 'rescue failed');
      return 'stranded, rescued to ' + obs.name;
    }],
    ['win-casual', () => {
      const winExp = startExpedition(seed, meta);
      const winTrace = playCasual(winExp, { targetSystems: 72 });
      A(winExp.endState && winExp.endState.kind === 'victory', 'no victory: ' + JSON.stringify(winTrace));
      A(winTrace.sol <= 110, 'casual SOL ' + winTrace.sol);
      const rank = expeditionRankFor(winExp);
      A(rank.index >= 6, 'rank too low: ' + rank.name);
      const dryExp = startExpedition(seed, meta);
      const dryTrace = playCasual(dryExp, { targetSystems: 72, allowRefuel: false });
      A(dryExp.endState && dryExp.endState.kind === 'stranded', 'no-refuel did not strand: ' + JSON.stringify(dryTrace));
      A(dryTrace.systems < 72, 'no-refuel completed');
      e = winExp;
      return 'victory SOL ' + winTrace.sol + ', banked ' + F(winTrace.banked) + ', rank ' + rank.name + '; no-refuel stranded at ' + dryTrace.systems + '/72';
    }],
    ['restart', () => {
      const cb = e.meta.expeditionsCompleted;
      const fresh = startExpedition(seed, e.meta);
      A(fresh.counters.systemsCharted === 0, 'charted not reset');
      A(fresh.sol === 1, 'SOL not reset');
      A(fresh.meta.expeditionsCompleted === cb && cb >= 1, 'meta lost');
      e = fresh;
      return 'fresh expedition, meta retained (' + cb + ' completed)';
    }],
  ];
  steps.forEach(([name, fn], index) => {
    const number = index + 1;
    try {
      const detail = fn();
      results.push({ number, pass: true, detail });
      console.log('AUTOPILOT ' + number + ' PASS ' + name + (detail ? ' — ' + detail : ''));
    } catch (err) {
      results.push({ number, pass: false, detail: String(err && err.message ? err.message : err) });
      console.log('AUTOPILOT ' + number + ' FAIL ' + name + ' — ' + results[results.length - 1].detail);
    }
  });
  const passed = results.filter((r) => r.pass).length;
  console.log('AUTOPILOT DONE ' + passed + '/10');
  return { exp: e, results, passed };
}

function restoreExpedition(save) {
  const e = startExpedition(save.seed);
  e.sol = save.sol; e.scansCastTotal = save.scansCastTotal;
  e.banked = save.banked; e.unbanked = save.unbanked;
  Object.assign(e.ship, save.ship);
  e.counters = Object.assign(emptyCounters(), save.counters);
  e.ownedRelics = new Set(save.ownedRelics);
  e.log = save.log || [];
  save.systems.forEach((saved, index) => {
    const sys = e.chart.systems[index];
    Object.assign(sys, saved);
    if (saved.charted) e.metKinds.add(sys.kindId);
  });
  save.hazards.forEach((saved, index) => { if (e.hazards[index]) Object.assign(e.hazards[index], saved); });
  for (const setId of completedSets(e.ownedRelics)) applySetBonus(e, setId);
  e.sectorsEntered = new Set([0, sectorOfPoint(e.ship.x, e.ship.y)]);
  refreshMedals(e); return e;
}

function mirrorHudToDom(e) {
  const gauge = document.getElementById('starlight-gauge'), clock = document.getElementById('sol-clock'), logPanel = document.getElementById('discovery-log');
  if (gauge) gauge.textContent = 'STARLIGHT (FUEL) ' + Math.round(e.ship.starlight);
  if (clock) clock.textContent = 'SOL ' + e.sol + ' · ALIGNMENT IN ' + (ALIGNMENT_DEADLINE_SOL - e.sol) + ' SOLS';
  if (logPanel) logPanel.textContent = e.log.slice(-3).map((entry) => entry.title + ' — ' + entry.detail).join(' · ');
}

function handleLiveKeys(e, input) {
  if (consumePressed(input, 'KeyM')) { cycleScreen(e); clearClicks(input); }
  if (consumePressed(input, 'KeyH')) e.overlay = e.overlay === 'help' ? null : 'help';
  if (consumePressed(input, 'KeyP')) { e.overlay = e.overlay === 'pause' ? null : 'pause'; e.confirmRestart = false; }
  if (consumePressed(input, 'Escape')) { if (e.overlay) { e.overlay = null; e.confirmRestart = false; } else e.overlay = 'pause'; }
  if (consumePressed(input, 'KeyN')) e.muted = !e.muted;
  if (consumePressed(input, 'Enter') && e.endState) acceptRescue(e);
  if (consumePressed(input, 'KeyR') && (e.overlay === 'pause' || e.endState)) {
    if (e.confirmRestart) { Object.assign(e, startExpedition(e.seed, e.meta)); e.overlay = null; clearExpedition(); }
    else e.confirmRestart = true;
  }
}

function boot() {
  const canvas = document.getElementById('orrery-chart'), ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = params.has('seed') ? Number(params.get('seed')) : DEFAULT_SEED;
  const shot = params.get('shot');
  if (shot) { runShotScene(shot, seed, ctx); return; }
  if (params.get('autopilot')) {
    const outcome = runAutopilot(seed);
    drawFrame(ctx, outcome.exp);
    window.__autopilotResults = outcome.results;
    markShotReady();
    return;
  }
  const save = loadExpedition();
  const e = save && save.seed === seed ? restoreExpedition(save) : startExpedition(seed);
  const input = createInput(canvas);
  window.addEventListener('keydown', ensureAudio, { once: true });
  window.addEventListener('mousedown', ensureAudio, { once: true });
  let lastTime = performance.now(), accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;
    handleLiveKeys(e, input);
    const click = consumePlotClick(input);
    if (click && !e.overlay && !e.endState && (e.screen === 'chart' || e.screen === 'survey')) {
      const camera = e.camera || { x: e.ship.x, y: e.ship.y, viewX: 0, viewY: 112, viewW: 952, viewH: 488 };
      const aim = aimPointFromMouse({ mouse: click }, camera);
      plotCourse(e, aim.worldX, aim.worldY);
      if (e.course && e.course.systemId !== null) e.routeComparison = compareRoutes(e, e.course.systemId);
    }
    if (!e.overlay) {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= SIM_STEP_SECONDS && steps < 8) {
        const thrust = readThrustKeys(input);
        tickExpedition(e, SIM_STEP_SECONDS, {
          thrustX: thrust.x, thrustY: thrust.y,
          boost: isHeld(input, 'ShiftLeft') || isHeld(input, 'ShiftRight'),
          brake: isHeld(input, 'KeyX'), surveyHeld: isHeld(input, 'KeyE'),
          scan: consumePressed(input, 'Space'),
        });
        accumulator -= SIM_STEP_SECONDS; steps++;
      }
      if (steps === 8) accumulator = 0;
    }
    clearPressed(input);
    e.saveTimer += elapsed;
    if (e.saveTimer > 5 && !e.endState) { e.saveTimer = 0; saveExpedition(e); }
    drawFrame(ctx, e); mirrorHudToDom(e);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}

export function runShotScene(scene, seed, ctx) {
  let e;
  if (scene === 'survey') e = stageSurveyCloseUp(seed);
  else if (scene === 'atlas') e = stageAtlas(seed);
  else if (scene === 'meridian') e = stageMeridianEndgame(seed);
  else e = stageCoverScan(seed);
  drawFrame(ctx, e);
  window.__stagingTrace = readCounters(e);
  console.log('STAGING ' + scene + ' seed ' + seed + ' ' + JSON.stringify(window.__stagingTrace));
  const finish = () => { drawFrame(ctx, e); requestAnimationFrame(() => { drawFrame(ctx, e); markShotReady(); }); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(finish);
  else finish();
  return e;
}
