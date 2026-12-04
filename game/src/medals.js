// Medals and ranks: 96 medals in 16 categories of 6 tiers, every tier a
// formula threshold over a live counter, so the medal count is always
// derived from play and never stored as a free number. Eight expedition
// ranks climb a doubling ladder of composite score.
import { MEDAL_TIER_COUNT } from './config.js';

export function medalThresholdsFor(base, fullClear) {
  const thresholds = [];
  for (let tier = 0; tier < MEDAL_TIER_COUNT; tier++) {
    const fraction = tier / (MEDAL_TIER_COUNT - 1);
    const value = Math.round(base * Math.pow(fullClear / base, fraction));
    const previous = thresholds.length > 0 ? thresholds[thresholds.length - 1] : 0;
    thresholds.push(Math.max(previous + 1, value));
  }
  return thresholds;
}

function category(id, counterKey, name, base, fullClear) {
  return { id, counterKey, name, base, fullClear, thresholds: medalThresholdsFor(base, fullClear) };
}

export const MEDAL_CATEGORIES = [
  category(0, 'systemsCharted', 'Chartmaker', 1, 72),
  category(1, 'relicsRecovered', 'Relic Keeper', 1, 48),
  category(2, 'scansCast', 'Pulse Caster', 1, 60),
  category(3, 'hazardsWeathered', 'Storm Rider', 1, 12),
  category(4, 'nearStrandings', 'Close Shave', 1, 8),
  category(5, 'pointsBanked', 'Vault Keeper', 1000, 10000000),
  category(6, 'setsCompleted', 'Set Finisher', 1, 6),
  category(7, 'deepSectorsReached', 'Deep Goer', 1, 8),
  category(8, 'surveysCompleted', 'Surveyor', 1, 72),
  category(9, 'cachesFound', 'Cache Finder', 1, 14),
  category(10, 'hullRepairs', 'Hull Tender', 1, 10),
  category(11, 'routesPlotted', 'Course Plotter', 1, 48),
  category(12, 'discoveriesLogged', 'Log Keeper', 1, 96),
  category(13, 'observatoryBanks', 'Bank Runner', 1, 14),
  category(14, 'driftDistance', 'Long Drifter', 1000, 48000),
  category(15, 'expeditionsCompleted', 'Expeditioner', 1, 12),
];

export function tiersEarnedIn(categoryDef, counterValue) {
  let earned = 0;
  for (const threshold of categoryDef.thresholds) {
    if (counterValue >= threshold) earned++;
  }
  return earned;
}

export function awardMedals(counters) {
  const earned = [];
  let count = 0;
  for (const categoryDef of MEDAL_CATEGORIES) {
    const value = counters[categoryDef.counterKey] || 0;
    const tiers = tiersEarnedIn(categoryDef, value);
    count += tiers;
    for (let tier = 1; tier <= tiers; tier++) {
      earned.push({ categoryId: categoryDef.id, tier, name: categoryDef.name });
    }
  }
  return { earned, count };
}

export function medalCountFor(counters) {
  return awardMedals(counters).count;
}

export function newMedalsSince(counters, previousEarnedKeys) {
  const now = awardMedals(counters).earned;
  return now.filter((medal) => !previousEarnedKeys.has(medal.categoryId + ':' + medal.tier));
}

export const EXPEDITION_RANKS = [
  { name: 'Ink Apprentice', threshold: 0 },
  { name: 'Chart Reader', threshold: 4000 },
  { name: 'Surveyor', threshold: 10000 },
  { name: 'Pathfinder', threshold: 22000 },
  { name: 'Star Captain', threshold: 45000 },
  { name: 'Ring Keeper', threshold: 90000 },
  { name: 'Grand Cartographer', threshold: 150000 },
  { name: 'Meridian Keeper', threshold: 176500 },
];

export function compositeScoreFor(exp) {
  return Math.round(
    exp.counters.systemsCharted * 1000 +
    exp.counters.relicsRecovered * 2000 +
    exp.banked / 1000,
  );
}

export function expeditionRankFor(exp) {
  const composite = compositeScoreFor(exp);
  let index = 0;
  for (let i = 0; i < EXPEDITION_RANKS.length; i++) {
    if (composite >= EXPEDITION_RANKS[i].threshold) index = i;
  }
  const next = index + 1 < EXPEDITION_RANKS.length ? EXPEDITION_RANKS[index + 1] : null;
  return {
    index,
    name: EXPEDITION_RANKS[index].name,
    composite,
    nextThreshold: next ? next.threshold : null,
    nextName: next ? next.name : null,
  };
}

export function rankThresholdsIncreasing() {
  for (let i = 1; i < EXPEDITION_RANKS.length; i++) {
    if (EXPEDITION_RANKS[i].threshold <= EXPEDITION_RANKS[i - 1].threshold) return false;
  }
  return true;
}
