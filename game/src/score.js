// Scoring: every discovery is VALUE x DEPTH x RISK, shown live in the math
// line. Points stay unbanked — at risk — until the ship docks at an
// observatory; stranding or wrecking loses the unbanked pile.
import {
  FIRST_IN_SECTOR_VALUE,
  GRAND_ORRERY_BONUS,
  KIND_VALUE_BASE,
  KIND_VALUE_PER_TYPE_RARITY,
  KIND_VALUE_PER_VARIANT_RARITY,
  MAX_DISCOVERY_VALUE,
  RELIC_FIND_VALUE,
  RISK_EXPOSURE_UNBANKED,
  SECTOR_COMPLETE_BONUS_PER_SECTOR,
  SET_COMPLETE_VALUE,
  STRANDING_BANKED_LOSS_MINIMUM,
  STRANDING_BANKED_LOSS_RATE,
  WRECK_BANKED_LOSS_RATE,
} from './config.js';
import { kindValueBase } from './world-kinds.js';

export function depthTierFor(system) {
  return system.sector + 1;
}

export function riskTierFor(exp, system, hazardWarning) {
  let risk = 1;
  if (hazardWarning) {
    if (hazardWarning.inside && hazardWarning.kind.hullPerSecond > 0) risk += 2;
    else if (hazardWarning.inside) risk += 1;
    else if (hazardWarning.distance <= 40) risk += 1;
  }
  if (exp.unbanked >= RISK_EXPOSURE_UNBANKED) risk += 1;
  return Math.min(4, risk);
}

export function discoveryValue(input) {
  let value = kindValueBase(
    input.system.kindId,
    KIND_VALUE_BASE,
    KIND_VALUE_PER_TYPE_RARITY,
    KIND_VALUE_PER_VARIANT_RARITY,
  );
  if (input.bonusValue) value += input.bonusValue;
  if (input.relicId !== null && input.relicId !== undefined) value += RELIC_FIND_VALUE;
  if (input.setCompleted) value += SET_COMPLETE_VALUE;
  if (input.firstInSector) value += FIRST_IN_SECTOR_VALUE;
  return value;
}

export function scoreDiscovery(input) {
  const value = discoveryValue(input);
  const depth = depthTierFor(input.system);
  const risk = input.risk;
  return {
    value,
    depth,
    risk,
    total: value * depth * risk,
    mathText: formatScoreNumber(value) + ' × DEPTH ' + depth + ' × RISK ' + risk + ' = ' + formatScoreNumber(value * depth * risk),
  };
}

export function maxDiscoveryValue() {
  return MAX_DISCOVERY_VALUE;
}

export function sectorCompletionBonus(sectorIndex) {
  return SECTOR_COMPLETE_BONUS_PER_SECTOR * (sectorIndex + 1);
}

export function grandOrreryBonus() {
  return GRAND_ORRERY_BONUS;
}

export function bankPointsAtObservatory(exp) {
  const bankedNow = exp.unbanked;
  exp.banked += bankedNow;
  exp.unbanked = 0;
  exp.counters.pointsBanked += bankedNow;
  exp.counters.observatoryBanks++;
  return bankedNow;
}

export function strandingLoss(exp, wrecked) {
  if (wrecked) {
    return Math.round(exp.banked * WRECK_BANKED_LOSS_RATE);
  }
  return Math.max(STRANDING_BANKED_LOSS_MINIMUM, Math.round(exp.banked * STRANDING_BANKED_LOSS_RATE));
}

export function applyRescue(exp, wrecked) {
  const loss = Math.min(exp.banked, strandingLoss(exp, wrecked));
  exp.banked -= loss;
  const lostUnbanked = exp.unbanked;
  exp.unbanked = 0;
  return { loss, lostUnbanked };
}

export function formatScoreNumber(value) {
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
