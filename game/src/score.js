// Scoring: VALUE x DEPTH x RISK, unbanked until an observatory banks it; rescue burns banked points.
import { FIRST_VALUE, KIND_VALUE_BASE, KIND_VALUE_TYPE, KIND_VALUE_VARIANT, RELIC_VALUE, RISK_AT, SET_VALUE, STRAND_LOSS_MIN, STRAND_LOSS_RATE, WRECK_LOSS_RATE } from './config.js';
import { kindValueBase } from './world-kinds.js';

export function riskTierFor(e,sys,hazardWarning){
  let risk=1;
  if(hazardWarning){
    if(hazardWarning.inside&&hazardWarning.kind.hullRate>0)risk+=2;
    else if(hazardWarning.inside||hazardWarning.distance<=40)risk+=1;
  }
  if(e.unbanked>=RISK_AT)risk+=1;
  return Math.min(4,risk);
}
export function discoveryValue(input){
  let value=kindValueBase(input.system.kindId,KIND_VALUE_BASE,KIND_VALUE_TYPE,KIND_VALUE_VARIANT);
  if(input.bonusValue)value+=input.bonusValue;
  if(input.relicId!==null&&input.relicId!==undefined)value+=RELIC_VALUE;
  if(input.setCompleted)value+=SET_VALUE;
  if(input.firstInSector)value+=FIRST_VALUE;
  return value;
}
export function scoreDiscovery(input){
  const value=discoveryValue(input),depth=input.system.sector+1,risk=input.risk;
  return{value,depth,risk,total:value*depth*risk,mathText:formatScoreNumber(value)+' × DEPTH '+depth+' × RISK '+risk+' = '+formatScoreNumber(value*depth*risk)};
}
export function bankPointsAtObservatory(e){
  const now=e.unbanked;
  e.banked+=now;e.unbanked=0;
  e.counters.bankedPts+=now;e.counters.banks++;
}
export function applyRescue(e,wrecked){
  const loss=Math.min(e.banked,wrecked?Math.round(e.banked*WRECK_LOSS_RATE):Math.max(STRAND_LOSS_MIN,Math.round(e.banked*STRAND_LOSS_RATE)));
  e.banked-=loss;e.unbanked=0;
  return{loss};
}
export function formatScoreNumber(value){
  const rounded=Math.round(value);
  return(rounded<0?'-':'')+String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g,',');
}
