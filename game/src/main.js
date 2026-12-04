// BRASS ORRERY boot and orchestration: owns the expedition object, wires
// the injected dependencies (seeded RNG, scoring, relics, medals) into the
// early modules, runs the fixed-step loop, and stages shot scenes last.
import {
  ALIGNMENT_DEADLINE_SOL,
  AUTOPILOT_STEP_SECONDS,
  CACHE_REFILL,
  DEFAULT_SEED,
  DOCK_RANGE,
  GARDEN_REFILL,
  HULL_MAX,
  RESCUE_HULL,
  RESCUE_STARLIGHT,
  SHRINE_REPAIR,
  SIM_STEP_SECONDS,
  STARLIGHT_CAP,
  STAR_SYSTEM_COUNT,
  STRANDED_SPEED_THRESHOLD,
} from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { chartedInSector, generateStarChart, nearestSystem, sectorName, sectorOfPoint, siteKindById } from './star-chart.js';
import { castScanPulse, updateScanPulse } from './scan-pulse.js';
import { advanceSolClock, applySetBonus, completeSurvey, defaultBonuses, discoveryBurstFor, logDiscovery, surveySite, surveyTargetFor } from './survey-discoveries.js';
import { applyThrust, brakeToHold, burnStarlight, createShip, driftShip, shipSpeed, steerToward } from './orrery-ship.js';
import { blindZonesOf, hazardKindById, hazardWarningFor, placeHazardZones, revealHazardsInSector, updateHazards } from './hazards.js';
import { compareRoutes, courseReadout, plotCourse, routeFlightCost } from './route-planner.js';
import { applyRescue, bankPointsAtObservatory, formatScoreNumber, grandOrreryBonus, riskTierFor, scoreDiscovery, sectorCompletionBonus } from './score.js';
import { completedSets, nextUpgradeFor, ownedInSet, relicById, setProgressText } from './relics.js';
import { awardMedals, expeditionRankFor, medalCountFor } from './medals.js';
import { drawStarChart, drawSurveyCloseUp } from './render-chart.js';
import { drawDiscoveryBurst, drawEndOverlay, drawHelpOverlay, drawHudFrame, drawNextUpgradePanel, drawPauseOverlay, drawScanChip, mainRegionFor } from './render-hud.js';
import { drawOrreryAssembly, drawRoutePanel, drawStarMap, drawWorldAtlas } from './render-atlas.js';
import { createSeededRandom, deriveSeed } from './rng.js';
import { aimPointFromMouse, clearClicks, clearPressed, consumePlotClick, consumePressed, createInput, isHeld, readThrustKeys } from './input.js';
import { clearExpedition, loadExpedition, loadMetaProgress, saveExpedition, saveMetaProgress } from './expedition-save.js';
import { markShotReady, stageAtlas, stageCoverScan, stageMeridianEndgame, stageSurveyCloseUp } from './shots.js';

export function emptyCounters() {
  return {
    systemsCharted: 0,
    relicsRecovered: 0,
    scansCast: 0,
    hazardsWeathered: 0,
    nearStrandings: 0,
    pointsBanked: 0,
    setsCompleted: 0,
    deepSectorsReached: 1,
    surveysCompleted: 0,
    cachesFound: 0,
    hullRepairs: 0,
    routesPlotted: 0,
    discoveriesLogged: 0,
    observatoryBanks: 0,
    driftDistance: 0,
    expeditionsCompleted: 0,
  };
}

export function startExpedition(seed, meta) {
  const random = createSeededRandom(seed);
  const chart = generateStarChart(seed, random.fork('galaxy'));
  const hazards = placeHazardZones(chart, random.fork('hazards'));
  const home = chart.systems[chart.homeSystemId];
  const exp = {
    seed,
    chart,
    hazards,
    ship: createShip(home.x, home.y),
    counters: emptyCounters(),
    sol: 1,
    scansCastTotal: 0,
    banked: 0,
    unbanked: 0,
    lastScore: null,
    ownedRelics: new Set(),
    metKinds: new Set(),
    bonuses: defaultBonuses(),
    log: [],
    screen: 'chart',
    overlay: null,
    endState: null,
    confirmRestart: false,
    scan: null,
    scanCooldown: 0,
    survey: null,
    surveySystem: null,
    lastSurveyedSystem: null,
    burst: null,
    course: null,
    routeComparison: null,
    fragmentCallout: null,
    sectorsEntered: new Set([0]),
    dockedAt: null,
    lowStarlight: false,
    zeroStarlightTime: 0,
    starlightRefilledTotal: 0,
    medalCount: 0,
    medalKeys: new Set(),
    time: 0,
    camera: null,
    contextPrompt: 'SPACE — scan for systems',
    muted: false,
    meta: meta || loadMetaProgress(),
    saveTimer: 0,
  };
  exp.counters.expeditionsCompleted = exp.meta.expeditionsCompleted;
  logDiscovery(exp, {
    title: 'Expedition begins',
    detail: home.name + ' · SOL 1 · 2,400 starlight',
    kind: 'start',
  });
  refreshMedals(exp);
  return exp;
}

export function refreshMedals(exp) {
  exp.counters.driftDistance = Math.round(exp.ship.driftDistance);
  const awarded = awardMedals(exp.counters);
  exp.medalCount = awarded.count;
  exp.medalKeys = new Set(awarded.earned.map((medal) => medal.categoryId + ':' + medal.tier));
  return awarded;
}

export function setScreen(exp, screen) {
  exp.screen = screen;
  return exp.screen;
}

export function cycleScreen(exp) {
  if (exp.screen === 'chart' || exp.screen === 'survey') exp.screen = 'starmap';
  else if (exp.screen === 'starmap') exp.screen = 'atlas';
  else exp.screen = 'chart';
  return exp.screen;
}

function applySiteOutcome(exp, outcome) {
  const siteOutcome = outcome.siteOutcome;
  if (!siteOutcome) return;
  const system = outcome.system;
  if (siteOutcome.kind === 'refuel') {
    const gain = system.siteKindId === 'cache' ? CACHE_REFILL : GARDEN_REFILL;
    exp.starlightRefilledTotal += Math.min(STARLIGHT_CAP, exp.ship.starlight + gain) - exp.ship.starlight;
    exp.ship.starlight = Math.min(STARLIGHT_CAP, exp.ship.starlight + gain);
    exp.counters.cachesFound++;
    logDiscovery(exp, { title: siteKindById(system.siteKindId).name, detail: '+' + gain + ' starlight', kind: 'refuel' });
  } else if (siteOutcome.kind === 'repair') {
    exp.ship.hull = Math.min(HULL_MAX, exp.ship.hull + SHRINE_REPAIR);
    exp.counters.hullRepairs++;
    logDiscovery(exp, { title: 'Pilgrim Shrine', detail: 'hull +' + SHRINE_REPAIR, kind: 'repair' });
  } else if (siteOutcome.kind === 'bank') {
    dockAtObservatory(exp, system, true);
  } else if (siteOutcome.kind === 'info') {
    if (system.siteKindId === 'signal-buoy') {
      const target = nearestSystem(exp.chart, system.x, system.y, (other) => !other.revealed);
      if (target) {
        target.revealed = true;
        logDiscovery(exp, { title: 'Signal Buoy', detail: target.name + ' revealed', kind: 'info' });
      }
    } else if (system.siteKindId === 'rogue-moon') {
      const revealed = revealHazardsInSector(exp, system.sector);
      logDiscovery(exp, { title: 'Rogue Moon', detail: revealed + ' hazards charted in sector', kind: 'info' });
    } else if (system.siteKindId === 'ancient-gate') {
      let revealed = 0;
      const sorted = exp.chart.systems
        .filter((other) => !other.revealed)
        .sort((a, b) => Math.hypot(a.x - system.x, a.y - system.y) - Math.hypot(b.x - system.x, b.y - system.y));
      for (const target of sorted.slice(0, 3)) {
        target.revealed = true;
        revealed++;
      }
      logDiscovery(exp, { title: 'Ancient Gate', detail: revealed + ' systems remembered', kind: 'info' });
    }
  } else if (siteOutcome.kind === 'gamble-loss') {
    if (siteOutcome.hullDamage) exp.ship.hull = Math.max(0, exp.ship.hull - siteOutcome.hullDamage);
    if (siteOutcome.starlightLoss) burnStarlight(exp.ship, siteOutcome.starlightLoss);
    logDiscovery(exp, { title: siteKindById(system.siteKindId).name, detail: siteOutcome.text, kind: 'gamble' });
  } else if (siteOutcome.kind === 'gamble-win') {
    logDiscovery(exp, { title: siteKindById(system.siteKindId).name, detail: siteOutcome.text, kind: 'gamble' });
  }
}

export function dockAtObservatory(exp, system, fromSurvey) {
  const bankedNow = exp.unbanked;
  const meaningful = bankedNow > 0 || exp.ship.starlight < STARLIGHT_CAP - 30 || exp.ship.hull < HULL_MAX - 3;
  if (bankedNow > 0) {
    bankPointsAtObservatory(exp);
  }
  const repaired = exp.ship.hull < HULL_MAX - 3;
  exp.starlightRefilledTotal += STARLIGHT_CAP - exp.ship.starlight;
  exp.ship.starlight = STARLIGHT_CAP;
  exp.ship.hull = HULL_MAX;
  if (repaired) exp.counters.hullRepairs++;
  exp.dockedAt = system.id;
  if (meaningful) {
    logDiscovery(exp, {
      title: 'Observatory — ' + system.name,
      detail: 'banked ' + formatScoreNumber(bankedNow) + ' · starlight full',
      kind: 'bank',
    });
  }
  return bankedNow;
}

function applySurveyOutcome(exp, outcome) {
  const system = outcome.system;
  const setsBefore = completedSets(exp.ownedRelics).length;
  let setCompleted = false;
  let relicInfo = null;
  if (outcome.relicId !== null) {
    relicInfo = relicById(outcome.relicId);
    exp.ownedRelics.add(outcome.relicId);
    exp.counters.relicsRecovered++;
    setCompleted = ownedInSet(exp.ownedRelics, relicInfo.setId) === 8;
    if (setCompleted) applySetBonus(exp, relicInfo.setId);
  }
  exp.counters.setsCompleted = completedSets(exp.ownedRelics).length;
  const warning = hazardWarningFor(exp);
  const risk = riskTierFor(exp, system, warning);
  const bonusValue = outcome.siteOutcome && outcome.siteOutcome.bonusValue ? outcome.siteOutcome.bonusValue : 0;
  const scored = scoreDiscovery({
    system,
    relicId: outcome.relicId,
    setCompleted,
    firstInSector: outcome.firstInSector,
    bonusValue,
    risk,
  });
  exp.unbanked += scored.total;
  exp.lastScore = scored;
  exp.counters.systemsCharted++;
  exp.counters.surveysCompleted++;
  exp.metKinds.add(system.kindId);
  exp.lastSurveyedSystem = system;
  exp.surveySystem = system;
  if (outcome.relicId !== null && relicInfo) {
    logDiscovery(exp, {
      title: 'Relic — ' + relicInfo.label,
      detail: relicInfo.setName + ' ' + setProgressText(exp.ownedRelics, relicInfo.setId) + ' · +' + formatScoreNumber(scored.total),
      kind: 'relic',
    });
    if (setCompleted) {
      logDiscovery(exp, {
        title: relicInfo.setName + ' complete',
        detail: relicInfo.bonusName + ': ' + relicInfo.bonusText,
        kind: 'set',
      });
    }
  } else {
    logDiscovery(exp, {
      title: system.name,
      detail: outcome.kind.label + ' charted · +' + formatScoreNumber(scored.total),
      kind: 'survey',
    });
  }
  applySiteOutcome(exp, outcome);
  if (outcome.fragment) {
    const fragmentSystem = exp.chart.systems[outcome.fragment.systemId];
    exp.fragmentCallout = { systemId: outcome.fragment.systemId, distance: outcome.fragment.distance, t: 0 };
    logDiscovery(exp, {
      title: 'Chart fragment',
      detail: fragmentSystem.name + ' revealed · ' + outcome.fragment.distance + ' px',
      kind: 'fragment',
    });
  }
  if (chartedInSector(exp.chart, system.sector) === 9) {
    const bonus = sectorCompletionBonus(system.sector);
    exp.banked += bonus;
    exp.counters.pointsBanked += bonus;
    logDiscovery(exp, {
      title: sectorName(system.sector) + ' complete',
      detail: '+' + formatScoreNumber(bonus) + ' banked',
      kind: 'sector',
    });
  }
  advanceSolClock(exp, 'survey');
  exp.burst = discoveryBurstFor(
    outcome,
    scored,
    relicInfo ? relicInfo.label : null,
    relicInfo ? setProgressText(exp.ownedRelics, relicInfo.setId) : null,
  );
  exp.burst.t = 0;
  refreshMedals(exp);
  return scored;
}

export function completeExpedition(exp, kind) {
  if (exp.endState) return exp.endState;
  if (kind === 'victory') {
    exp.banked += exp.unbanked + grandOrreryBonus();
    exp.counters.pointsBanked += exp.unbanked + grandOrreryBonus();
    exp.unbanked = 0;
    exp.meta.expeditionsCompleted++;
    exp.counters.expeditionsCompleted = exp.meta.expeditionsCompleted;
    exp.meta.bestScore = Math.max(exp.meta.bestScore, exp.banked);
    exp.meta.bestMedals = Math.max(exp.meta.bestMedals, exp.medalCount);
    for (const kindId of exp.metKinds) {
      if (!exp.meta.metKinds.includes(kindId)) exp.meta.metKinds.push(kindId);
    }
    saveMetaProgress(exp.meta);
    logDiscovery(exp, { title: 'Grand Orrery assembled', detail: '72/72 systems · score ' + formatScoreNumber(exp.banked), kind: 'victory' });
  }
  if (kind === 'alignment') {
    exp.meta.expeditionsCompleted++;
    exp.counters.expeditionsCompleted = exp.meta.expeditionsCompleted;
    saveMetaProgress(exp.meta);
  }
  exp.endState = { kind };
  exp.confirmRestart = false;
  refreshMedals(exp);
  return exp.endState;
}

export function handleExpeditionEnd(exp) {
  return exp.endState;
}

export function acceptRescue(exp) {
  if (!exp.endState) return null;
  const wrecked = exp.endState.kind === 'wrecked';
  if (exp.endState.kind !== 'stranded' && !wrecked) return null;
  const result = applyRescue(exp, wrecked);
  const observatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory');
  if (observatory) {
    exp.ship.x = observatory.x;
    exp.ship.y = observatory.y;
    observatory.revealed = true;
  }
  exp.ship.vx = 0;
  exp.ship.vy = 0;
  exp.ship.starlight = RESCUE_STARLIGHT;
  if (wrecked) exp.ship.hull = RESCUE_HULL;
  exp.endState = null;
  exp.screen = 'chart';
  logDiscovery(exp, {
    title: 'Rescue tow',
    detail: '−' + formatScoreNumber(result.loss) + ' banked · unbanked lost',
    kind: 'rescue',
  });
  refreshMedals(exp);
  return result;
}

function driftCanReachRefuel(exp) {
  let x = exp.ship.x;
  let y = exp.ship.y;
  let vx = exp.ship.vx;
  let vy = exp.ship.vy;
  const dt = 0.25;
  for (let step = 0; step < 240; step++) {
    for (const zone of exp.hazards) {
      if (Math.hypot(zone.x - x, zone.y - y) > zone.radius) continue;
      if (zone.kindId === 'gravity-reef') {
        const dx = zone.x - x;
        const dy = zone.y - y;
        const dist = Math.max(40, Math.hypot(dx, dy));
        vx += (dx / dist) * 34 * dt;
        vy += (dy / dist) * 34 * dt;
      } else if (zone.kindId === 'the-stillness') {
        const still = Math.max(0, 1 - dt * 1.9);
        vx *= still;
        vy *= still;
      } else if (zone.kindId === 'hull-leeches') {
        const drag = Math.max(0, 1 - dt * 0.85);
        vx *= drag;
        vy *= drag;
      }
    }
    x += vx * dt;
    y += vy * dt;
    if (x < 24 || x > 4376) vx = 0;
    if (y < 24 || y > 1776) vy = 0;
    x = Math.max(24, Math.min(4376, x));
    y = Math.max(24, Math.min(1776, y));
    const speed = Math.hypot(vx, vy);
    if (speed < 30) {
      vx *= Math.max(0, 1 - dt * 0.9);
      vy *= Math.max(0, 1 - dt * 0.9);
    }
    const refuel = nearestSystem(exp.chart, x, y, (system) => {
      if (system.siteKindId === 'observatory') return true;
      if ((system.siteKindId === 'cache' || system.siteKindId === 'garden-anchor') && !system.charted) return true;
      return false;
    });
    if (refuel && Math.hypot(refuel.x - x, refuel.y - y) <= DOCK_RANGE) return true;
    if (Math.hypot(vx, vy) < 1.5) break;
  }
  return false;
}

function updateContextPrompt(exp) {
  if (exp.endState) {
    exp.contextPrompt = exp.endState.kind === 'victory' ? 'The Grand Orrery turns. R — new expedition' : 'ENTER — rescue · R — restart';
    return;
  }
  if (exp.survey) {
    const target = exp.chart.systems[exp.survey.systemId];
    exp.contextPrompt = exp.survey.paused ? 'Survey paused — hold E in range' : 'SURVEYING ' + target.name + '…';
    return;
  }
  const target = surveyTargetFor(exp);
  if (target) {
    exp.contextPrompt = 'HOLD E — SURVEY ' + target.name;
    return;
  }
  if (exp.ship.starlight < 400) {
    exp.contextPrompt = 'STARLIGHT LOW — reach a cache or observatory';
    return;
  }
  const revealedUncharted = exp.chart.systems.some((system) => system.revealed && !system.charted);
  exp.contextPrompt = revealedUncharted ? 'Fly to a revealed system · SPACE scans further' : 'SPACE — scan for systems';
}

export function tickExpedition(exp, dt, controls) {
  const input = controls || {};
  exp.time += dt;
  if (exp.endState) {
    updateContextPrompt(exp);
    return exp;
  }
  if (input.scan) {
    const outcome = castScanPulse(exp, blindZonesOf(exp));
    if (outcome.cast) {
      exp.counters.scansCast++;
      advanceSolClock(exp, 'scan');
      for (const zone of exp.hazards) {
        if (Math.hypot(zone.x - exp.ship.x, zone.y - exp.ship.y) <= exp.scan.radius + zone.radius * 0.4) {
          zone.revealed = true;
        }
      }
      playBlip(exp, 880, 0.12);
    }
  }
  updateScanPulse(exp, dt);
  const thrustX = input.thrustX || 0;
  const thrustY = input.thrustY || 0;
  if (input.brake) {
    brakeToHold(exp.ship, dt);
  } else if (thrustX !== 0 || thrustY !== 0) {
    applyThrust(exp.ship, thrustX, thrustY, dt, { boost: input.boost, burnFactor: exp.bonuses.thrustBurnFactor });
  } else {
    exp.ship.thrusting = false;
    exp.ship.braking = false;
  }
  driftShip(exp.ship, dt);
  const hazardEvents = updateHazards(exp, dt);
  if (hazardEvents.weatheredNow.length > 0) {
    exp.counters.hazardsWeathered += hazardEvents.weatheredNow.length;
    for (const zone of hazardEvents.weatheredNow) {
      logDiscovery(exp, { title: 'Weathered ' + zone.kindId.replace(/-/g, ' '), detail: 'hazard cleared', kind: 'hazard' });
    }
  }
  if (hazardEvents.lureSprung) {
    logDiscovery(exp, { title: 'Pirate beacon!', detail: 'false cache — 150 starlight taken', kind: 'hazard' });
  }
  const sector = sectorOfPoint(exp.ship.x, exp.ship.y);
  if (!exp.sectorsEntered.has(sector)) {
    exp.sectorsEntered.add(sector);
    exp.counters.deepSectorsReached = Math.max(exp.counters.deepSectorsReached, sector + 1);
    advanceSolClock(exp, 'sector');
    logDiscovery(exp, { title: 'Entered ' + sectorName(sector), detail: 'SOL ' + exp.sol, kind: 'sector' });
  }
  const observatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory' && system.charted);
  if (observatory && Math.hypot(observatory.x - exp.ship.x, observatory.y - exp.ship.y) <= DOCK_RANGE) {
    if (exp.dockedAt !== observatory.id || exp.unbanked > 0 || exp.ship.starlight < STARLIGHT_CAP || exp.ship.hull < HULL_MAX) {
      dockAtObservatory(exp, observatory, false);
      playBlip(exp, 660, 0.15);
    }
  } else {
    exp.dockedAt = null;
  }
  if (exp.ship.starlight < 100) exp.lowStarlight = true;
  if (exp.lowStarlight && exp.ship.starlight >= 100) {
    exp.counters.nearStrandings++;
    exp.lowStarlight = false;
  }
  if (exp.ship.starlight <= 0) exp.zeroStarlightTime += dt;
  else exp.zeroStarlightTime = 0;
  const target = surveyTargetFor(exp);
  if (input.surveyHeld && target) {
    exp.surveySystem = target;
    const result = surveySite(exp, target, dt, true, hazardEvents.damaged);
    if (result.complete) {
      const surveyRandom = createSeededRandom(deriveSeed(exp.seed, 'survey-' + exp.counters.surveysCompleted));
      const outcome = completeSurvey(exp, target, surveyRandom);
      applySurveyOutcome(exp, outcome);
      playBlip(exp, 990, 0.18);
    }
  } else if (exp.survey) {
    const surveySystem = exp.chart.systems[exp.survey.systemId];
    surveySite(exp, surveySystem, dt, false, hazardEvents.damaged);
  }
  if (exp.survey && exp.survey.progress > 0) exp.screen = 'survey';
  else if (exp.screen === 'survey' && !exp.burst) exp.screen = 'chart';
  if (exp.burst) {
    exp.burst.t += dt;
    if (exp.burst.t > 8) exp.burst = null;
  }
  if (exp.fragmentCallout) {
    exp.fragmentCallout.t += dt;
    if (exp.fragmentCallout.t > 12) exp.fragmentCallout = null;
  }
  if (exp.counters.systemsCharted >= STAR_SYSTEM_COUNT) {
    completeExpedition(exp, 'victory');
  } else if (exp.ship.hull <= 0) {
    completeExpedition(exp, 'wrecked');
  } else if (exp.sol >= ALIGNMENT_DEADLINE_SOL) {
    completeExpedition(exp, 'alignment');
  } else if (exp.ship.starlight <= 0 && ((shipSpeed(exp.ship) < STRANDED_SPEED_THRESHOLD && !driftCanReachRefuel(exp)) || exp.zeroStarlightTime > 20)) {
    completeExpedition(exp, 'stranded');
  }
  refreshMedals(exp);
  updateContextPrompt(exp);
  return exp;
}

export function drawFrame(ctx, exp) {
  const region = mainRegionFor(exp);
  ctx.fillStyle = '#e9d9b4';
  ctx.fillRect(0, 0, 1280, 720);
  if (exp.screen === 'starmap') {
    drawStarMap(ctx, exp, region);
  } else if (exp.screen === 'atlas') {
    drawWorldAtlas(ctx, exp, region);
  } else if (exp.screen === 'survey') {
    drawSurveyCloseUp(ctx, exp, region);
  } else {
    exp.camera = drawStarChart(ctx, exp, region);
    drawScanChip(ctx, exp, region);
    if (exp.routeComparison) {
      drawRoutePanel(ctx, exp, region.x + region.w - 452, region.y + 12, 436);
      drawNextUpgradePanel(ctx, exp, region.x + region.w - 452, region.y + 188, 436);
    }
    if (sectorOfPoint(exp.ship.x, exp.ship.y) === 7) {
      drawOrreryAssembly(ctx, exp, region.x + 12, region.y + 12, 430, 150);
    }
  }
  if (exp.screen === 'chart' || exp.screen === 'survey') drawDiscoveryBurst(ctx, exp, region);
  drawHudFrame(ctx, exp);
  if (exp.overlay === 'pause') drawPauseOverlay(ctx, exp);
  if (exp.overlay === 'help') drawHelpOverlay(ctx, exp);
  if (exp.endState) drawEndOverlay(ctx, exp);
}

let audioContext = null;
export function playBlip(exp, frequency, seconds) {
  if (exp.muted || typeof window === 'undefined') return;
  try {
    if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';
    gain.gain.setValueAtTime(0.08, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + seconds);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + seconds);
  } catch {
    // Audio is decoration; silence is always acceptable.
  }
}

export function ensureAudio() {
  if (audioContext || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) audioContext = new AudioCtor();
  } catch {
    audioContext = null;
  }
}

export function autopilotStep(exp, options) {
  const opts = options || {};
  if (opts.flyTarget) {
    steerToward(exp.ship, opts.flyTarget.x, opts.flyTarget.y, AUTOPILOT_STEP_SECONDS, {
      boost: opts.boost,
      burnFactor: exp.bonuses.thrustBurnFactor,
      arriveRadius: opts.arriveRadius,
    });
  }
  tickExpedition(exp, AUTOPILOT_STEP_SECONDS, {
    scan: Boolean(opts.scan),
    surveyHeld: Boolean(opts.surveyHeld),
  });
}

export function flyTo(exp, x, y, options) {
  const opts = options || {};
  const arriveRadius = opts.arriveRadius || 40;
  const maxSteps = opts.maxSteps || 1500;
  const hullFloor = opts.hullFloor || 0;
  const waypoints = routeWaypoints(exp, x, y);
  let steps = 0;
  for (const waypoint of waypoints) {
    let bestDist = Math.hypot(waypoint.x - exp.ship.x, waypoint.y - exp.ship.y);
    let stallSteps = 0;
    while (steps < maxSteps) {
      const dist = Math.hypot(waypoint.x - exp.ship.x, waypoint.y - exp.ship.y);
      const finalLeg = waypoint === waypoints[waypoints.length - 1];
      if (finalLeg && dist <= arriveRadius && shipSpeed(exp.ship) < 40) break;
      if (!finalLeg && dist <= 70) break;
      if (exp.endState) break;
      if (hullFloor > 0 && exp.ship.hull < hullFloor) {
        return { arrived: false, steps, aborted: 'hull' };
      }
      if (exp.ship.starlight < 150 && dist > 260) {
        return { arrived: false, steps, aborted: 'starlight' };
      }
      if (dist < bestDist - 24) {
        bestDist = dist;
        stallSteps = 0;
      } else {
        stallSteps++;
        if (stallSteps > 270) return { arrived: false, steps, aborted: 'stalled' };
      }
      autopilotStep(exp, { flyTarget: waypoint, arriveRadius: finalLeg ? arriveRadius : 70, boost: opts.boost });
      steps++;
    }
  }
  return { arrived: Math.hypot(x - exp.ship.x, y - exp.ship.y) <= arriveRadius + 30, steps };
}

export function routeWaypoints(exp, x, y) {
  const cautious = exp.ship.hull < 60 || Boolean(exp.avoidObservatories);
  const triggerMargin = cautious ? 110 : 46;
  const offsetMargin = cautious ? 300 : 150;
  const avoidZones = exp.hazards.slice();
  if (exp.avoidObservatories) {
    for (const system of exp.chart.systems) {
      if (system.siteKindId === 'observatory' && system.charted) {
        avoidZones.push({ x: system.x, y: system.y, radius: 260, kindId: 'observatory-avoid' });
      }
    }
  }
  const points = [{ x: exp.ship.x, y: exp.ship.y }, { x, y }];
  for (let pass = 0; pass < 3; pass++) {
    let inserted = false;
    for (let i = 0; i < points.length - 1 && !inserted; i++) {
      const from = points[i];
      const to = points[i + 1];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const lengthSq = dx * dx + dy * dy;
      if (lengthSq === 0) continue;
      for (const zone of avoidZones) {
        if (zone.kindId === 'dark-nebula' || zone.kindId === 'pirate-beacon') continue;
        const t = Math.max(0, Math.min(1, ((zone.x - from.x) * dx + (zone.y - from.y) * dy) / lengthSq));
        const closestX = from.x + dx * t;
        const closestY = from.y + dy * t;
        const closestDist = Math.hypot(zone.x - closestX, zone.y - closestY);
        if (closestDist < zone.radius + triggerMargin && t > 0.08 && t < 0.92) {
          const length = Math.sqrt(lengthSq);
          let side = ((zone.x - from.x) * dy - (zone.y - from.y) * dx) > 0 ? -1 : 1;
          const offset = zone.radius + offsetMargin;
          let waypoint = {
            x: zone.x + (-dy / length) * side * offset,
            y: zone.y + (dx / length) * side * offset,
          };
          const insideZone = (point) => avoidZones.some((other) =>
            other.kindId !== 'dark-nebula' && other.kindId !== 'pirate-beacon' &&
            Math.hypot(other.x - point.x, other.y - point.y) < other.radius + 30);
          if (insideZone(waypoint)) {
            side = -side;
            waypoint = {
              x: zone.x + (-dy / length) * side * offset,
              y: zone.y + (dx / length) * side * offset,
            };
          }
          points.splice(i + 1, 0, waypoint);
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) break;
  }
  return points.slice(1);
}

export function surveyApproachPoints(exp, system) {
  const scored = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const candidate = {
      x: system.x + Math.cos(angle) * 78,
      y: system.y + Math.sin(angle) * 78,
    };
    let score = -Math.hypot(candidate.x - exp.ship.x, candidate.y - exp.ship.y) * 0.02;
    for (const zone of exp.hazards) {
      const dist = Math.hypot(zone.x - candidate.x, zone.y - candidate.y);
      const kind = hazardKindById(zone.kindId);
      if (kind && kind.hullPerSecond > 0) {
        if (dist < zone.radius) score -= 1000;
        else if (dist < zone.radius + 25) score -= 150;
      } else if (zone.kindId === 'gravity-reef' || zone.kindId === 'the-stillness' || zone.kindId === 'hull-leeches') {
        if (dist < zone.radius) score -= 80;
      }
    }
    scored.push({ x: candidate.x, y: candidate.y, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function surveyApproachPoint(exp, system) {
  return surveyApproachPoints(exp, system)[0];
}

export function scanNow(exp) {
  autopilotStep(exp, { scan: true });
  for (let i = 0; i < 45; i++) autopilotStep(exp, {});
  return exp.scan;
}

export function surveyNow(exp, system) {
  if (!system.revealed) {
    flyTo(exp, system.x, system.y, { arriveRadius: 300, hullFloor: 30 });
    scanNow(exp);
    if (!system.revealed) {
      flyTo(exp, system.x, system.y, { arriveRadius: 60, hullFloor: 30 });
      scanNow(exp);
    }
    if (!system.revealed) return false;
  }
  const approaches = surveyApproachPoints(exp, system);
  let approachIndex = 0;
  let approach = approaches[0];
  const starlightAtStart = exp.ship.starlight;
  flyTo(exp, approach.x, approach.y, { arriveRadius: 20, hullFloor: 30 });
  let guard = 0;
  let stalledSteps = 0;
  let lastProgress = -1;
  while (!system.charted && guard < 2600 && !exp.endState) {
    if (exp.ship.hull < 50) return false;
    if (starlightAtStart - exp.ship.starlight > 380) return false;
    if (guard % 60 === 59) {
      const warning = hazardWarningFor(exp);
      if (warning && warning.inside && warning.kind.hullPerSecond > 0) {
        flyTo(exp, approach.x, approach.y, { arriveRadius: 20, hullFloor: 30 });
      }
    }
    autopilotStep(exp, { surveyHeld: true, flyTarget: approach, arriveRadius: 8 });
    const progress = exp.survey && exp.survey.systemId === system.id ? exp.survey.progress : 0;
    if (progress > lastProgress + 0.001) {
      lastProgress = progress;
      stalledSteps = 0;
    } else {
      stalledSteps++;
      if (stalledSteps > 110 && approachIndex < approaches.length - 1) {
        approachIndex++;
        approach = approaches[approachIndex];
        flyTo(exp, approach.x, approach.y, { arriveRadius: 20, hullFloor: 30 });
        stalledSteps = 0;
        lastProgress = -1;
      }
    }
    guard++;
  }
  return system.charted;
}

export function dockNow(exp) {
  const chartedObservatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory' && system.charted);
  const anyObservatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory');
  const candidates = [];
  if (chartedObservatory && anyObservatory && chartedObservatory.id !== anyObservatory.id) {
    const chartedDist = Math.hypot(chartedObservatory.x - exp.ship.x, chartedObservatory.y - exp.ship.y);
    const anyDist = Math.hypot(anyObservatory.x - exp.ship.x, anyObservatory.y - exp.ship.y);
    if (chartedDist < anyDist + 1600) candidates.push(chartedObservatory, anyObservatory);
    else candidates.push(anyObservatory, chartedObservatory);
  } else if (anyObservatory) {
    candidates.push(anyObservatory);
  }
  for (const observatory of candidates) {
    if (!observatory.charted) surveyNow(exp, observatory);
    if (!observatory.charted) continue;
    flyTo(exp, observatory.x, observatory.y, { arriveRadius: 30 });
    for (let i = 0; i < 10 && exp.dockedAt !== observatory.id; i++) autopilotStep(exp, {});
    if (exp.dockedAt === observatory.id) return true;
  }
  return false;
}

export function refuelNow(exp) {
  const refuel = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => {
    if (system.siteKindId === 'observatory') return true;
    if ((system.siteKindId === 'cache' || system.siteKindId === 'garden-anchor') && !system.charted) return true;
    return false;
  });
  if (!refuel) return false;
  if (refuel.siteKindId === 'observatory') return dockNow(exp);
  if (surveyNow(exp, refuel)) return true;
  return dockNow(exp);
}

export function readCounters(exp) {
  refreshMedals(exp);
  const rank = expeditionRankFor(exp);
  return {
    systems: exp.counters.systemsCharted,
    sol: exp.sol,
    starlight: Math.round(exp.ship.starlight),
    hull: Math.round(exp.ship.hull),
    relics: exp.counters.relicsRecovered,
    medals: exp.medalCount,
    metKinds: exp.metKinds.size,
    banked: exp.banked,
    unbanked: exp.unbanked,
    rankIndex: rank.index,
    rankName: rank.name,
    scans: exp.counters.scansCast,
    sector: sectorOfPoint(exp.ship.x, exp.ship.y),
    endState: exp.endState ? exp.endState.kind : null,
  };
}

export function playCasual(exp, options) {
  const opts = options || {};
  const targetSystems = opts.targetSystems || STAR_SYSTEM_COUNT;
  const allowRefuel = opts.allowRefuel !== false;
  const bankThreshold = opts.bankThreshold || 240000;
  const refuelThreshold = opts.refuelThreshold || 1100;
  const preferMetKinds = Boolean(opts.preferMetKinds);
  const avoid = new Map();
  const isAvoided = (system) => avoid.has(system.id) && exp.counters.systemsCharted < avoid.get(system.id) + 3;
  const markAvoid = (system) => avoid.set(system.id, exp.counters.systemsCharted);
  let guard = 0;
  let lastSystems = -1;
  while (exp.counters.systemsCharted < targetSystems && !exp.endState && guard < 240) {
    if (exp.counters.systemsCharted !== lastSystems) {
      lastSystems = exp.counters.systemsCharted;
      guard = 0;
    }
    guard++;
    if (allowRefuel && exp.ship.hull < 70) {
      if (exp.traceCasual) exp.casualTrace.push('iter ' + guard + ' dock-hull star ' + Math.round(exp.ship.starlight));
      if (dockNow(exp)) continue;
    }
    if (allowRefuel && exp.ship.starlight < refuelThreshold) {
      if (exp.traceCasual) exp.casualTrace.push('iter ' + guard + ' refuel star ' + Math.round(exp.ship.starlight) + ' pos ' + Math.round(exp.ship.x) + ',' + Math.round(exp.ship.y));
      if (refuelNow(exp)) continue;
    }
    if (allowRefuel && exp.unbanked > bankThreshold) {
      if (exp.traceCasual) exp.casualTrace.push('iter ' + guard + ' dock-bank star ' + Math.round(exp.ship.starlight));
      if (dockNow(exp)) continue;
    }
    if (exp.ship.hull < (allowRefuel ? 55 : 68)) {
      const shrine = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'pilgrim-shrine' && !system.charted && !isAvoided(system));
      if (shrine) {
        if (surveyNow(exp, shrine)) continue;
        markAvoid(shrine);
      } else if (allowRefuel) {
        dockNow(exp);
        continue;
      }
    }
    const pickTarget = (extra) => nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
      system.revealed && !system.charted && !isAvoided(system) &&
      (allowRefuel || (system.siteKindId !== 'cache' && system.siteKindId !== 'garden-anchor' && system.siteKindId !== 'observatory')) &&
      (!extra || extra(system)));
    let target = pickTarget((system) =>
      exp.hazards.every((zone) => Math.hypot(zone.x - system.x, zone.y - system.y) > zone.radius + 30));
    if (!target) target = pickTarget(null);
    if (!target && avoid.size > 0) {
      avoid.clear();
      target = pickTarget(null);
    }
    if (preferMetKinds && target) {
      const metTarget = pickTarget((system) => exp.metKinds.has(system.kindId));
      if (metTarget) target = metTarget;
    }
    if (!target) {
      scanNow(exp);
      target = pickTarget(null);
      if (!target) {
        const unrevealed = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => !system.revealed && !isAvoided(system));
        if (!unrevealed) break;
        flyTo(exp, unrevealed.x, unrevealed.y, { arriveRadius: 60 });
        scanNow(exp);
        if (!unrevealed.revealed) markAvoid(unrevealed);
        continue;
      }
    }
    if (allowRefuel) {
      const toTarget = Math.hypot(target.x - exp.ship.x, target.y - exp.ship.y);
      const refuelAfter = nearestSystem(exp.chart, target.x, target.y, (system) => {
        if (system.siteKindId === 'observatory') return true;
        if ((system.siteKindId === 'cache' || system.siteKindId === 'garden-anchor') && !system.charted) return true;
        return false;
      });
      const escape = refuelAfter ? Math.hypot(refuelAfter.x - target.x, refuelAfter.y - target.y) : 1600;
      const needed = (routeFlightCost(toTarget) + routeFlightCost(escape)) * 1.8 + 320;
      if (exp.ship.starlight < needed) {
        if (exp.traceCasual) exp.casualTrace.push('iter ' + guard + ' afford-refuel needed ' + Math.round(needed) + ' star ' + Math.round(exp.ship.starlight) + ' target ' + target.id);
        refuelNow(exp);
        continue;
      }
    }
    plotCourse(exp, target.x, target.y);
    const surveyed = surveyNow(exp, target);
    if (exp.traceCasual) {
      exp.casualTrace.push('iter ' + guard + ' target ' + target.id + ' surveyed ' + surveyed + ' star ' + Math.round(exp.ship.starlight) + ' hull ' + Math.round(exp.ship.hull) + ' pos ' + Math.round(exp.ship.x) + ',' + Math.round(exp.ship.y) + ' sys ' + exp.counters.systemsCharted);
    }
    if (!surveyed && !exp.endState) {
      markAvoid(target);
      if (allowRefuel) dockNow(exp);
    }
    if (!allowRefuel && exp.ship.starlight < 220 && !exp.endState) {
      for (let attempt = 0; attempt < 8 && !exp.endState && exp.ship.starlight > 0; attempt++) {
        const goal = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
          !system.charted && system.siteKindId !== 'cache' && system.siteKindId !== 'garden-anchor' && system.siteKindId !== 'observatory');
        if (!goal) break;
        surveyNow(exp, goal);
      }
      let burnSteps = 0;
      while (!exp.endState && exp.ship.starlight > 0 && burnSteps < 2400) {
        let farthest = null;
        let farthestDist = -1;
        for (const system of exp.chart.systems) {
          if (system.charted) continue;
          const dist = Math.hypot(system.x - exp.ship.x, system.y - exp.ship.y);
          if (dist > farthestDist) {
            farthestDist = dist;
            farthest = system;
          }
        }
        if (!farthest) break;
        autopilotStep(exp, { flyTarget: { x: farthest.x, y: farthest.y }, boost: true });
        burnSteps++;
      }
      for (let step = 0; step < 750 && !exp.endState; step++) autopilotStep(exp, {});
      break;
    }
  }
  return readCounters(exp);
}

export function stagingApi() {
  return {
    startExpedition,
    tickExpedition,
    autopilotStep,
    flyTo,
    scanNow,
    surveyNow,
    dockNow,
    refuelNow,
    playCasual,
    readCounters,
    setScreen,
    plotCourseTo(exp, systemId) {
      const system = exp.chart.systems[systemId];
      plotCourse(exp, system.x, system.y);
      exp.routeComparison = compareRoutes(exp, systemId);
      return exp.routeComparison;
    },
    advanceSeconds(exp, seconds) {
      const steps = Math.round(seconds / AUTOPILOT_STEP_SECONDS);
      for (let i = 0; i < steps; i++) autopilotStep(exp, {});
    },
    advanceScanTo(exp, fraction) {
      const targetT = 1.2 * fraction;
      let guard = 0;
      while (exp.scan && exp.scan.t < targetT && guard < 200) {
        autopilotStep(exp, {});
        guard++;
      }
    },
  };
}

function autopilotAssert(condition, message) {
  if (!condition) throw new Error(message);
}

export function runAutopilot(seed) {
  const results = [];
  const step = (number, name, fn) => {
    try {
      const detail = fn();
      results.push({ number, pass: true, detail });
      console.log('AUTOPILOT ' + number + ' PASS ' + name + (detail ? ' — ' + detail : ''));
    } catch (err) {
      results.push({ number, pass: false, detail: String(err && err.message ? err.message : err) });
      console.log('AUTOPILOT ' + number + ' FAIL ' + name + ' — ' + results[results.length - 1].detail);
    }
  };
  const meta = { bestScore: 0, expeditionsCompleted: 0, metKinds: [], bestMedals: 0 };
  let exp = startExpedition(seed, meta);
  step(1, 'launch', () => {
    autopilotAssert(exp.chart.systems.length === 72, 'systems ' + exp.chart.systems.length);
    autopilotAssert(exp.ship.starlight === 2400, 'starlight ' + exp.ship.starlight);
    autopilotAssert(exp.sol === 1, 'SOL ' + exp.sol);
    return '72 systems, 2400 starlight, SOL 1';
  });
  step(2, 'scan', () => {
    scanNow(exp);
    autopilotAssert(Math.round(exp.ship.starlight) === 2310, 'starlight ' + exp.ship.starlight);
    autopilotAssert(exp.scan && exp.scan.revealedCount >= 3, 'revealed ' + (exp.scan && exp.scan.revealedCount));
    return exp.scan.revealedCount + ' systems revealed, −90 starlight';
  });
  let firstTarget = null;
  step(3, 'fly', () => {
    firstTarget = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) =>
      system.revealed && !system.charted && system.id !== exp.chart.homeSystemId && system.siteKindId !== 'observatory');
    autopilotAssert(firstTarget, 'no revealed target');
    const starlightBefore = exp.ship.starlight;
    let sawDrift = false;
    for (let i = 0; i < 900; i++) {
      autopilotStep(exp, { flyTarget: { x: firstTarget.x, y: firstTarget.y }, arriveRadius: 34 });
      if (shipSpeed(exp.ship) > 20) sawDrift = true;
      if (Math.hypot(firstTarget.x - exp.ship.x, firstTarget.y - exp.ship.y) <= 60 && shipSpeed(exp.ship) < 40) break;
    }
    autopilotAssert(Math.hypot(firstTarget.x - exp.ship.x, firstTarget.y - exp.ship.y) <= 110, 'not in survey range');
    autopilotAssert(exp.ship.starlight < starlightBefore, 'no starlight spent');
    autopilotAssert(sawDrift, 'drift never live');
    return 'arrived at ' + firstTarget.name + ', spent ' + Math.round(starlightBefore - exp.ship.starlight);
  });
  step(4, 'survey', () => {
    const solBefore = exp.sol;
    surveyNow(exp, firstTarget);
    autopilotAssert(exp.counters.systemsCharted === 1, 'charted ' + exp.counters.systemsCharted);
    autopilotAssert(exp.log.length >= 2, 'log missing');
    autopilotAssert(exp.unbanked > 0, 'unbanked 0');
    autopilotAssert(exp.lastScore && exp.lastScore.total === exp.lastScore.value * exp.lastScore.depth * exp.lastScore.risk, 'burst math mismatch');
    autopilotAssert(exp.sol > solBefore, 'SOL did not advance');
    return 'charted 1/72, unbanked ' + formatScoreNumber(exp.unbanked) + ', SOL ' + exp.sol;
  });
  step(5, 'refuel-bank', () => {
    const starlightBefore = exp.ship.starlight;
    dockNow(exp);
    autopilotAssert(exp.ship.starlight > starlightBefore, 'starlight did not increase');
    autopilotAssert(exp.unbanked === 0 && exp.banked > 0, 'banking failed');
    return 'banked ' + formatScoreNumber(exp.banked) + ', starlight ' + Math.round(exp.ship.starlight);
  });
  step(6, 'sector-jump', () => {
    const solBefore = exp.sol;
    const scansBefore = exp.scansCastTotal;
    const surveysBefore = exp.counters.surveysCompleted;
    const goal = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.sector === 1);
    autopilotAssert(goal, 'no sector II system');
    const comparison = compareRoutes(exp, goal.id);
    autopilotAssert(comparison, 'no route comparison');
    const predicted = comparison.routeB.cost;
    const legStarlightBefore = exp.ship.starlight;
    const refilledBefore = exp.starlightRefilledTotal;
    scanNow(exp);
    flyTo(exp, goal.x, goal.y, { arriveRadius: 40 });
    const burned = legStarlightBefore + (exp.starlightRefilledTotal - refilledBefore) - exp.ship.starlight;
    autopilotAssert(sectorOfPoint(exp.ship.x, exp.ship.y) >= 1, 'sector did not advance');
    const sectorSol = exp.sol - solBefore - (exp.counters.surveysCompleted - surveysBefore) - Math.floor(exp.scansCastTotal / 3) + Math.floor(scansBefore / 3);
    autopilotAssert(sectorSol >= 1, 'sector SOL missing');
    const ratio = burned / predicted;
    autopilotAssert(ratio > 0.82 && ratio < 1.22, 'route cost off: predicted ' + predicted + ' burned ' + Math.round(burned));
    return 'Sector II reached, predicted ' + predicted + ' burned ' + Math.round(burned);
  });
  step(7, 'hazard', () => {
    let nearestZone = null;
    let nearestDist = Infinity;
    for (const zone of exp.hazards) {
      const dist = Math.hypot(zone.x - exp.ship.x, zone.y - exp.ship.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestZone = zone;
      }
    }
    flyTo(exp, nearestZone.x, nearestZone.y, { arriveRadius: 60 });
    const warning = hazardWarningFor(exp);
    autopilotAssert(warning && warning.distance >= 0, 'banner inactive');
    const hullBefore = exp.ship.hull;
    const starlightBefore = exp.ship.starlight;
    const speedBefore = shipSpeed(exp.ship);
    for (let i = 0; i < 60; i++) autopilotStep(exp, {});
    const effectApplied = exp.ship.hull < hullBefore || exp.ship.starlight < starlightBefore || shipSpeed(exp.ship) < speedBefore || nearestZone.revealed;
    autopilotAssert(effectApplied, 'hazard effect missing');
    flyTo(exp, exp.chart.systems[exp.chart.homeSystemId].x, exp.chart.systems[exp.chart.homeSystemId].y, { arriveRadius: 200 });
    return warning.kind.name + ' banner at ' + warning.distance + ' px, effect applied';
  });
  step(8, 'stranding-rescue', () => {
    let strandingSpot = null;
    let bestRefuelDist = -1;
    for (const system of exp.chart.systems) {
      if (system.sector < 5) continue;
      const refuel = nearestSystem(exp.chart, system.x, system.y, (other) =>
        other.siteKindId === 'observatory' || ((other.siteKindId === 'cache' || other.siteKindId === 'garden-anchor') && !other.charted));
      const dist = refuel ? Math.hypot(refuel.x - system.x, refuel.y - system.y) : 9999;
      if (dist > bestRefuelDist) {
        bestRefuelDist = dist;
        strandingSpot = system;
      }
    }
    flyTo(exp, strandingSpot.x, strandingSpot.y, { arriveRadius: 60 });
    burnStarlight(exp.ship, exp.ship.starlight);
    for (let i = 0; i < 600 && !exp.endState; i++) autopilotStep(exp, {});
    autopilotAssert(exp.endState && exp.endState.kind === 'stranded', 'stranded did not trigger: ' + (exp.endState && exp.endState.kind));
    acceptRescue(exp);
    const observatory = nearestSystem(exp.chart, exp.ship.x, exp.ship.y, (system) => system.siteKindId === 'observatory');
    autopilotAssert(Math.hypot(observatory.x - exp.ship.x, observatory.y - exp.ship.y) < 5, 'not at observatory');
    autopilotAssert(exp.unbanked === 0, 'unbanked kept');
    autopilotAssert(exp.ship.starlight === RESCUE_STARLIGHT, 'rescue starlight ' + exp.ship.starlight);
    return 'stranded, rescued to ' + observatory.name;
  });
  step(9, 'win-casual', () => {
    const winExp = startExpedition(seed, meta);
    const winTrace = playCasual(winExp, { targetSystems: 72 });
    autopilotAssert(winExp.endState && winExp.endState.kind === 'victory', 'no victory: ' + JSON.stringify(winTrace));
    autopilotAssert(winTrace.sol <= 110, 'casual SOL ' + winTrace.sol);
    const rank = expeditionRankFor(winExp);
    autopilotAssert(rank.index >= 6, 'rank too low: ' + rank.name);
    const dryExp = startExpedition(seed, meta);
    const dryTrace = playCasual(dryExp, { targetSystems: 72, allowRefuel: false });
    autopilotAssert(dryExp.endState && dryExp.endState.kind === 'stranded', 'no-refuel did not strand: ' + JSON.stringify(dryTrace));
    autopilotAssert(dryTrace.systems < 72, 'no-refuel completed');
    exp = winExp;
    return 'victory SOL ' + winTrace.sol + ', banked ' + formatScoreNumber(winTrace.banked) + ', rank ' + rank.name + '; no-refuel stranded at ' + dryTrace.systems + '/72';
  });
  step(10, 'restart', () => {
    const completedBefore = exp.meta.expeditionsCompleted;
    const fresh = startExpedition(seed, exp.meta);
    autopilotAssert(fresh.counters.systemsCharted === 0, 'charted not reset');
    autopilotAssert(fresh.sol === 1, 'SOL not reset');
    autopilotAssert(fresh.meta.expeditionsCompleted === completedBefore && completedBefore >= 1, 'meta lost');
    exp = fresh;
    return 'fresh expedition, meta retained (' + completedBefore + ' completed)';
  });
  const passed = results.filter((result) => result.pass).length;
  console.log('AUTOPILOT DONE ' + passed + '/10');
  return { exp, results, passed };
}

function restoreExpedition(save) {
  const exp = startExpedition(save.seed);
  exp.sol = save.sol;
  exp.scansCastTotal = save.scansCastTotal;
  exp.banked = save.banked;
  exp.unbanked = save.unbanked;
  exp.ship.x = save.ship.x;
  exp.ship.y = save.ship.y;
  exp.ship.starlight = save.ship.starlight;
  exp.ship.hull = save.ship.hull;
  exp.counters = Object.assign(emptyCounters(), save.counters);
  exp.ownedRelics = new Set(save.ownedRelics);
  exp.log = save.log || [];
  save.systems.forEach((saved, index) => {
    const system = exp.chart.systems[index];
    system.revealed = saved.revealed;
    system.charted = saved.charted;
    system.siteUsed = saved.siteUsed;
    system.relicTaken = saved.relicTaken;
    if (saved.charted) exp.metKinds.add(system.kindId);
  });
  save.hazards.forEach((saved, index) => {
    if (!exp.hazards[index]) return;
    exp.hazards[index].revealed = saved.revealed;
    exp.hazards[index].weathered = saved.weathered;
    exp.hazards[index].lureSprung = saved.lureSprung;
  });
  for (const setId of completedSets(exp.ownedRelics)) applySetBonus(exp, setId);
  exp.sectorsEntered = new Set([0, sectorOfPoint(exp.ship.x, exp.ship.y)]);
  refreshMedals(exp);
  return exp;
}

function mirrorHudToDom(exp) {
  const gauge = document.getElementById('starlight-gauge');
  const clock = document.getElementById('sol-clock');
  const logPanel = document.getElementById('discovery-log');
  if (gauge) gauge.textContent = 'STARLIGHT (FUEL) ' + Math.round(exp.ship.starlight);
  if (clock) clock.textContent = 'SOL ' + exp.sol + ' · ALIGNMENT IN ' + (ALIGNMENT_DEADLINE_SOL - exp.sol) + ' SOLS';
  if (logPanel) {
    logPanel.textContent = exp.log.slice(-3).map((entry) => entry.title + ' — ' + entry.detail).join(' · ');
  }
}

function handleLiveKeys(exp, input) {
  if (consumePressed(input, 'KeyM')) {
    cycleScreen(exp);
    clearClicks(input);
  }
  if (consumePressed(input, 'KeyH')) {
    exp.overlay = exp.overlay === 'help' ? null : 'help';
  }
  if (consumePressed(input, 'KeyP')) {
    exp.overlay = exp.overlay === 'pause' ? null : 'pause';
    exp.confirmRestart = false;
  }
  if (consumePressed(input, 'Escape')) {
    if (exp.overlay) {
      exp.overlay = null;
      exp.confirmRestart = false;
    } else {
      exp.overlay = 'pause';
    }
  }
  if (consumePressed(input, 'KeyN')) exp.muted = !exp.muted;
  if (consumePressed(input, 'Enter') && exp.endState) acceptRescue(exp);
  if (consumePressed(input, 'KeyR') && (exp.overlay === 'pause' || exp.endState)) {
    if (exp.confirmRestart) {
      const fresh = startExpedition(exp.seed, exp.meta);
      Object.assign(exp, fresh);
      exp.overlay = null;
      clearExpedition();
    } else {
      exp.confirmRestart = true;
    }
  }
}

function boot() {
  const canvas = document.getElementById('orrery-chart');
  const ctx = canvas.getContext('2d');
  window.__orrery = { startExpedition, stagingApi, tickExpedition, surveyNow, playCasual, readCounters, flyTo, autopilotStep, scanNow, dockNow, surveyApproachPoints, hazardWarningFor, routeWaypoints };
  const params = new URLSearchParams(window.location.search);
  const seed = params.has('seed') ? Number(params.get('seed')) : DEFAULT_SEED;
  const shot = params.get('shot');
  const autopilot = params.get('autopilot');
  if (shot) {
    runShotScene(shot, seed, ctx);
    return;
  }
  if (autopilot) {
    const outcome = runAutopilot(seed);
    drawFrame(ctx, outcome.exp);
    window.__autopilotResults = outcome.results;
    markShotReady();
    return;
  }
  const save = loadExpedition();
  const exp = save && save.seed === seed ? restoreExpedition(save) : startExpedition(seed);
  const input = createInput(canvas);
  window.addEventListener('keydown', ensureAudio, { once: true });
  window.addEventListener('mousedown', ensureAudio, { once: true });
  let lastTime = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;
    handleLiveKeys(exp, input);
    const click = consumePlotClick(input);
    if (click && !exp.overlay && !exp.endState) {
      const camera = exp.camera || { x: exp.ship.x, y: exp.ship.y, viewX: 0, viewY: 112, viewW: 952, viewH: 488 };
      const aim = aimPointFromMouse({ mouse: click }, camera);
      if (exp.screen === 'chart' || exp.screen === 'survey') {
        plotCourse(exp, aim.worldX, aim.worldY);
        if (exp.course && exp.course.systemId !== null) {
          exp.routeComparison = compareRoutes(exp, exp.course.systemId);
        }
      }
    }
    if (!exp.overlay) {
      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= SIM_STEP_SECONDS && steps < 8) {
        const thrust = readThrustKeys(input);
        tickExpedition(exp, SIM_STEP_SECONDS, {
          thrustX: thrust.x,
          thrustY: thrust.y,
          boost: isHeld(input, 'ShiftLeft') || isHeld(input, 'ShiftRight'),
          brake: isHeld(input, 'KeyX'),
          surveyHeld: isHeld(input, 'KeyE'),
          scan: consumePressed(input, 'Space'),
        });
        accumulator -= SIM_STEP_SECONDS;
        steps++;
      }
      if (steps === 8) accumulator = 0;
    }
    clearPressed(input);
    exp.saveTimer += elapsed;
    if (exp.saveTimer > 5 && !exp.endState) {
      exp.saveTimer = 0;
      saveExpedition(exp);
    }
    drawFrame(ctx, exp);
    mirrorHudToDom(exp);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}

export function runShotScene(scene, seed, ctx) {
  const api = stagingApi();
  let exp;
  if (scene === 'survey') exp = stageSurveyCloseUp(api, seed);
  else if (scene === 'atlas') exp = stageAtlas(api, seed);
  else if (scene === 'meridian') exp = stageMeridianEndgame(api, seed);
  else exp = stageCoverScan(api, seed);
  drawFrame(ctx, exp);
  window.__stagingTrace = api.readCounters(exp);
  window.__stagingExp = exp;
  console.log('STAGING ' + scene + ' seed ' + seed + ' ' + JSON.stringify(window.__stagingTrace));
  const finish = () => {
    drawFrame(ctx, exp);
    requestAnimationFrame(() => {
      drawFrame(ctx, exp);
      markShotReady();
    });
  };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(finish);
  } else {
    finish();
  }
  return exp;
}
