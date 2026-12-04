// Surveying: hold position until the kind is identified, the relic recovered, the site resolved.
import { BONUS_HULL_FACTOR, BONUS_RESERVE, BONUS_SCAN_COST, BONUS_SCAN_RADIUS, BONUS_SURVEY_FACTOR, BONUS_THRUST_FACTOR, RESERVE_AT, SCAN_COST, SCAN_RADIUS, SCANS_PER_SOL, SOL_DEADLINE, SURVEY_RANGE, SURVEY_SECONDS } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { distanceBetween, siteKindById } from './star-chart.js';

export function surveyDurationFor(e){return SURVEY_SECONDS*e.bonuses.surveyTimeFactor;}
export function surveyTargetFor(e){
  let best=null,bestDist=SURVEY_RANGE;
  for(const sys of e.chart.systems){
    if(sys.charted||!sys.revealed)continue;
    const dist=Math.hypot(sys.x-e.ship.x,sys.y-e.ship.y);
    if(dist<bestDist){best=sys;bestDist=dist;}
  }
  return best;
}
export function surveySite(e,sys,dt,holding,damaged){
  if(!e.survey||e.survey.systemId!==sys.id)e.survey={systemId:sys.id,progress:0,paused:false};
  const survey=e.survey;
  survey.paused=!holding||Math.hypot(sys.x-e.ship.x,sys.y-e.ship.y)>SURVEY_RANGE||damaged;
  if(!survey.paused)survey.progress=Math.min(1,survey.progress+dt/surveyDurationFor(e));
  return{complete:survey.progress>=1};
}
export function rollRelicFind(e,sys){return sys.relicId===null||sys.relicTaken?null:sys.relicId;}
export function chartFragmentFor(e,sys,random){
  if(random.next()>0.28)return null;
  let best=null,bestDist=Infinity;
  for(const other of e.chart.systems){
    if(other.revealed)continue;
    const dist=distanceBetween(sys,other);
    if(dist<bestDist){best=other;bestDist=dist;}
  }
  if(!best)return null;
  best.revealed=true;
  return{systemId:best.id,distance:Math.round(bestDist)};
}
const GAMBLES={
  'derelict-hulk':{chance:0.6,win:{bonusValue:9000,text:'Salvage: +9,000 value'},lose:{hullDamage:14,text:'Hulk tears open: hull −14'}},
  'wreck-field':{chance:0.65,win:{bonusValue:6000,text:'Salvage: +6,000 value'},lose:{hullDamage:10,text:'Wreckage strikes: hull −10'}},
  'comet-rendezvous':{chance:0.55,win:{bonusValue:12000,text:'Tail ridden: +12,000 value'},lose:{starlightLoss:160,text:'Comet glare: −160 starlight'}},
};
export function resolveSiteOutcome(e,sys,random){
  if(!sys.siteId||sys.siteUsed)return null;
  const site=siteKindById(sys.siteId);
  if(!site)return null;
  sys.siteUsed=true;
  if(site.fn!=='gamble')return{kind:site.fn,text:site.effect};
  const gamble=GAMBLES[site.id];
  return random.next()<gamble.chance?{kind:'gamble-win',...gamble.win}:{kind:'gamble-loss',...gamble.lose};
}
export function completeSurvey(e,sys,random){
  sys.charted=true;
  const firstInSector=e.chart.systems.every(other=>other.sector!==sys.sector||other.id===sys.id||!other.charted);
  const relicId=rollRelicFind(e,sys);
  if(relicId!==null)sys.relicTaken=true;
  const siteOutcome=resolveSiteOutcome(e,sys,random),fragment=chartFragmentFor(e,sys,random);
  e.survey=null;
  return{system:sys,kind:describeWorldKind(sys.kindId),firstInSector,relicId,siteOutcome,fragment};
}
export function logDiscovery(e,entry){
  e.log.push({title:entry.title,detail:entry.detail,kind:entry.kind,sol:e.sol});
  e.counters.finds++;
  if(e.log.length>40)e.log.splice(0,e.log.length-40);
}
export function discoveryBurstFor(outcome,scored,relicLabel,setProgress,totalText){
  if(outcome.relicId!==null&&relicLabel)return{headline:'RELIC FOUND — '+relicLabel,detail:'SET '+setProgress+' · +'+totalText+' UNBANKED'};
  return{headline:'SURVEY COMPLETE — '+outcome.kind.label+' · '+outcome.system.name,detail:'+'+totalText+' UNBANKED'};
}
export function advanceSolClock(e,eventKind){
  if(eventKind==='survey'||eventKind==='sector')e.sol+=1;
  if(eventKind==='scan'){e.scansTotal+=1;if(e.scansTotal%SCANS_PER_SOL===0)e.sol+=1;}
  return{sol:e.sol,alignmentIn:SOL_DEADLINE-e.sol,deadlineReached:e.sol>=SOL_DEADLINE};
}
const SET_BONUSES=[
  ['scanCost',BONUS_SCAN_COST],['scanRadius',BONUS_SCAN_RADIUS],['hullDamageFactor',BONUS_HULL_FACTOR],
  ['surveyTimeFactor',BONUS_SURVEY_FACTOR],['thrustBurnFactor',BONUS_THRUST_FACTOR],['reserveThreshold',BONUS_RESERVE],
];
export function applySetBonus(e,setId){
  const bonus=SET_BONUSES[setId];
  if(bonus)e.bonuses[bonus[0]]=bonus[1];
}
export function defaultBonuses(){
  return{scanCost:SCAN_COST,scanRadius:SCAN_RADIUS,hullDamageFactor:1,surveyTimeFactor:1,thrustBurnFactor:1,reserveThreshold:RESERVE_AT};
}
