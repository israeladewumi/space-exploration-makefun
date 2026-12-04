// Surveying and discovery: hold position over a system until its kind is
// identified, its relic (if placement put one there) is recovered and its
// site outcome resolves. Discoveries feed the log, the burst panel and the
// SOL clock; scoring itself is applied by the caller from these outcomes.
import {
  ALIGNMENT_DEADLINE_SOL,
  BONUS_HULL_DAMAGE_FACTOR,
  BONUS_RESERVE_THRESHOLD,
  BONUS_SCAN_COST,
  BONUS_SCAN_RADIUS,
  BONUS_SURVEY_TIME_FACTOR,
  BONUS_THRUST_BURN_FACTOR,
  RESERVE_WARNING_STARLIGHT,
  SCAN_RADIUS,
  SCAN_STARLIGHT_COST,
  SCANS_PER_SOL,
  SURVEY_RANGE,
  SURVEY_SECONDS,
} from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { distanceBetween, siteKindById } from './star-chart.js';

export function surveyDurationFor(exp) {
  return SURVEY_SECONDS * exp.bonuses.surveyTimeFactor;
}

export function surveyTargetFor(exp) {
  let best = null;
  let bestDist = SURVEY_RANGE;
  for (const system of exp.chart.systems) {
    if (system.charted) continue;
    if (!system.revealed) continue;
    const dist = Math.hypot(system.x - exp.ship.x, system.y - exp.ship.y);
    if (dist < bestDist) {
      best = system;
      bestDist = dist;
    }
  }
  return best;
}

export function surveySite(exp, system, dt, holding, damaged) {
  const inRange = Math.hypot(system.x - exp.ship.x, system.y - exp.ship.y) <= SURVEY_RANGE;
  if (!exp.survey || exp.survey.systemId !== system.id) {
    exp.survey = { systemId: system.id, progress: 0, paused: false };
  }
  const survey = exp.survey;
  survey.paused = !holding || !inRange || damaged;
  if (holding && inRange && !damaged) {
    survey.progress += dt / surveyDurationFor(exp);
  }
  if (survey.progress >= 1) {
    survey.progress = 1;
    return { complete: true, progress: 1, paused: false };
  }
  return { complete: false, progress: survey.progress, paused: survey.paused };
}

export function rollRelicFind(exp, system) {
  if (system.relicId === null || system.relicTaken) return null;
  return system.relicId;
}

export function chartFragmentFor(exp, system, random) {
  if (random.next() > 0.28) return null;
  let best = null;
  let bestDist = Infinity;
  for (const other of exp.chart.systems) {
    if (other.revealed) continue;
    const dist = distanceBetween(system, other);
    if (dist < bestDist) {
      best = other;
      bestDist = dist;
    }
  }
  if (!best) return null;
  best.revealed = true;
  return { systemId: best.id, distance: Math.round(bestDist) };
}

export function resolveSiteOutcome(exp, system, random) {
  if (!system.siteKindId || system.siteUsed) return null;
  const site = siteKindById(system.siteKindId);
  if (!site) return null;
  system.siteUsed = true;
  if (site.fn === 'gamble') {
    const roll = random.next();
    if (site.id === 'derelict-hulk') {
      return roll < 0.6
        ? { kind: 'gamble-win', siteId: site.id, bonusValue: 9000, text: 'Salvage holds: +9,000 value' }
        : { kind: 'gamble-loss', siteId: site.id, hullDamage: 14, text: 'The hulk tears open: hull −14' };
    }
    if (site.id === 'wreck-field') {
      return roll < 0.65
        ? { kind: 'gamble-win', siteId: site.id, bonusValue: 6000, text: 'Wreck salvage: +6,000 value' }
        : { kind: 'gamble-loss', siteId: site.id, hullDamage: 10, text: 'Wreckage strikes: hull −10' };
    }
    return roll < 0.55
      ? { kind: 'gamble-win', siteId: site.id, bonusValue: 12000, text: 'Comet tail ridden: +12,000 value' }
      : { kind: 'gamble-loss', siteId: site.id, starlightLoss: 160, text: 'Comet glare scorches: −160 starlight' };
  }
  return { kind: site.fn, siteId: site.id, text: site.effect };
}

export function completeSurvey(exp, system, random) {
  system.charted = true;
  const kind = describeWorldKind(system.kindId);
  const firstInSector = exp.chart.systems.every(
    (other) => other.sector !== system.sector || other.id === system.id || !other.charted,
  );
  const relicId = rollRelicFind(exp, system);
  if (relicId !== null) system.relicTaken = true;
  const siteOutcome = resolveSiteOutcome(exp, system, random);
  const fragment = chartFragmentFor(exp, system, random);
  exp.survey = null;
  return {
    system,
    kind,
    firstInSector,
    relicId,
    siteOutcome,
    fragment,
  };
}

export function logDiscovery(exp, entry) {
  exp.log.push({
    title: entry.title,
    detail: entry.detail,
    kind: entry.kind,
    sol: exp.sol,
  });
  exp.counters.discoveriesLogged++;
  if (exp.log.length > 40) exp.log.splice(0, exp.log.length - 40);
}

export function recentLogEntries(exp, count) {
  return exp.log.slice(-count).reverse();
}

export function discoveryBurstFor(outcome, scored, relicLabel, setProgress) {
  if (outcome.relicId !== null && relicLabel) {
    return {
      headline: 'RELIC FOUND — ' + relicLabel,
      detail: 'SET ' + setProgress + ' · +' + formatPoints(scored.total) + ' UNBANKED',
      total: scored.total,
    };
  }
  return {
    headline: 'SURVEY COMPLETE — ' + outcome.kind.label + ' · ' + outcome.system.name,
    detail: '+' + formatPoints(scored.total) + ' UNBANKED',
    total: scored.total,
  };
}

export function formatPoints(value) {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    const fromRight = digits.length - i;
    out += digits[i];
    if (fromRight > 1 && fromRight % 3 === 1) out += ',';
  }
  return sign + out;
}

export function advanceSolClock(exp, eventKind) {
  const before = exp.sol;
  if (eventKind === 'survey') exp.sol += 1;
  if (eventKind === 'scan') {
    exp.scansCastTotal += 1;
    if (exp.scansCastTotal % SCANS_PER_SOL === 0) exp.sol += 1;
  }
  if (eventKind === 'sector') exp.sol += 1;
  return {
    sol: exp.sol,
    advanced: exp.sol - before,
    alignmentIn: ALIGNMENT_DEADLINE_SOL - exp.sol,
    deadlineReached: exp.sol >= ALIGNMENT_DEADLINE_SOL,
  };
}

export function applySetBonus(exp, setId) {
  if (setId === 0) exp.bonuses.scanCost = BONUS_SCAN_COST;
  if (setId === 1) exp.bonuses.scanRadius = BONUS_SCAN_RADIUS;
  if (setId === 2) exp.bonuses.hullDamageFactor = BONUS_HULL_DAMAGE_FACTOR;
  if (setId === 3) exp.bonuses.surveyTimeFactor = BONUS_SURVEY_TIME_FACTOR;
  if (setId === 4) exp.bonuses.thrustBurnFactor = BONUS_THRUST_BURN_FACTOR;
  if (setId === 5) exp.bonuses.reserveThreshold = BONUS_RESERVE_THRESHOLD;
  return exp.bonuses;
}

export function defaultBonuses() {
  return {
    scanCost: SCAN_STARLIGHT_COST,
    scanRadius: SCAN_RADIUS,
    hullDamageFactor: 1,
    surveyTimeFactor: 1,
    thrustBurnFactor: 1,
    reserveThreshold: RESERVE_WARNING_STARLIGHT,
  };
}
