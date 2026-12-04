// BRASS ORRERY boot and orchestration: expedition state, fixed-step loop, autopilot, shot staging.
import { AUTO_STEP, CACHE_REFILL, DEFAULT_SEED, DOCK_RANGE, GARDEN_REFILL, GRAND_ORRERY_BONUS, HULL_MAX, RESCUE_HULL, RESCUE_STARLIGHT, SECTOR_BONUS, SHRINE_REPAIR, SIM_STEP, SOL_DEADLINE, STARLIGHT_CAP, STAR_SYSTEM_COUNT, STRANDED_SPEED } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { chartedInSector, generateStarChart, nearestSystem, sectorName, sectorOfPoint, siteKindById } from './star-chart.js';
import { castScanPulse, updateScanPulse } from './scan-pulse.js';
import { advanceSolClock, applySetBonus, completeSurvey, defaultBonuses, discoveryBurstFor, logDiscovery, surveySite, surveyTargetFor } from './survey-discoveries.js';
import { applyThrust, brakeToHold, burnStarlight, createShip, driftShip, shipSpeed, steerToward } from './orrery-ship.js';
import { blindZonesOf, hazardKindById, hazardWarningFor, placeHazardZones, revealHazardsInSector, updateHazards } from './hazards.js';
import { compareRoutes, plotCourse } from './route-planner.js';
import { applyRescue, bankPointsAtObservatory, formatScoreNumber as F, riskTierFor, scoreDiscovery } from './score.js';
import { completedSets, ownedInSet, relicById, setProgressText } from './relics.js';
import { awardMedals, expeditionRankFor } from './medals.js';
import { drawLiveChartInset, drawStarChart, drawSurveyCloseUp } from './render-chart.js';
import { drawDiscoveryBurst, drawEndOverlay, drawHelpOverlay, drawHudFrame, drawNextUpgradePanel, drawPauseOverlay, drawScanChip, mainRegionFor } from './render-hud.js';
import { drawOrreryAssembly, drawRoutePanel, drawStarMap, drawWorldAtlas } from './render-atlas.js';
import { createSeededRandom, deriveSeed } from './rng.js';
import { aimPointFromMouse, clearClicks, clearPressed, consumePlotClick, consumePressed, createInput, isHeld, readThrustKeys } from './input.js';
import { clearExpedition, loadExpedition, loadMetaProgress, saveExpedition, saveMetaProgress } from './expedition-save.js';
import { markShotReady, stageAtlas, stageCoverScan, stageMeridianEndgame, stageSurveyCloseUp } from './shots.js';

const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearShip=(e,filter)=>nearestSystem(e.chart,e.ship.x,e.ship.y,filter);
const SYS=e=>e.chart.systems;
const note=(e,title,detail,kind)=>logDiscovery(e,{title,detail,kind});
const isRefuelSite=sys=>sys.siteId==='observatory'||((sys.siteId==='cache'||sys.siteId==='garden-anchor')&&!sys.charted);

export function emptyCounters(){
  const counters={deepSector:1};
  for(const key of['charted','relics','scans','weathered','closeCalls','bankedPts','sets','surveys','caches','repairs','routes','finds','banks','drift','expeditions'])counters[key]=0;
  return counters;
}
export function startExpedition(seed,meta){
  const random=createSeededRandom(seed),chart=generateStarChart(seed,random.fork('galaxy')),home=chart.systems[chart.homeSystemId];
  const e={seed,chart,hazards:placeHazardZones(chart,random.fork('hazards')),ship:createShip(home.x,home.y),counters:emptyCounters(),sol:1,scansTotal:0,banked:0,unbanked:0,lastScore:null,owned:new Set(),met:new Set(),bonuses:defaultBonuses(),log:[],screen:'chart',overlay:null,endState:null,confirm:false,scan:null,cooldown:0,survey:null,surveySys:null,lastSurveyed:null,burst:null,course:null,routeCmp:null,fragment:null,entered:new Set([0]),dockedAt:null,lowFuel:false,zeroTime:0,refilled:0,medalCount:0,time:0,camera:null,prompt:'SPACE — scan for systems',muted:false,meta:meta||loadMetaProgress(),saveT:0};
  e.counters.expeditions=e.meta.expeditions;
  note(e,'Expedition begins',home.name+' · SOL 1 · 2,400 starlight','start');
  refreshMedals(e);return e;
}
export function refreshMedals(e){
  e.counters.drift=Math.round(e.ship.drift);
  e.medalCount=awardMedals(e.counters).count;
}
export function setScreen(e,screen){e.screen=screen;}
export function cycleScreen(e){
  e.screen=e.screen==='chart'||e.screen==='survey'?'starmap':e.screen==='starmap'?'atlas':'chart';
}
function applySiteOutcome(e,outcome){
  const o=outcome.siteOutcome;
  if(!o)return;
  const sys=outcome.system,s=e.ship,siteName=()=>siteKindById(sys.siteId).name;
  if(o.kind==='refuel'){
    const gain=sys.siteId==='cache'?CACHE_REFILL:GARDEN_REFILL;
    e.refilled+=Math.min(STARLIGHT_CAP,s.starlight+gain)-s.starlight;
    s.starlight=Math.min(STARLIGHT_CAP,s.starlight+gain);e.counters.caches++;
    note(e,siteName(),'+'+gain+' starlight','refuel');
  }else if(o.kind==='repair'){s.hull=Math.min(HULL_MAX,s.hull+SHRINE_REPAIR);e.counters.repairs++;note(e,'Pilgrim Shrine','hull +'+SHRINE_REPAIR,'repair');}
  else if(o.kind==='bank')dockAtObservatory(e,sys,true);
  else if(o.kind==='info'){
    if(sys.siteId==='signal-buoy'){const t=nearestSystem(e.chart,sys.x,sys.y,other=>!other.revealed);if(t){t.revealed=true;note(e,'Signal Buoy',t.name+' revealed','info');}}
    else if(sys.siteId==='rogue-moon')note(e,'Rogue Moon',revealHazardsInSector(e,sys.sector)+' hazards charted','info');
    else if(sys.siteId==='ancient-gate'){
      const sorted=SYS(e).filter(other=>!other.revealed).sort((a,b)=>D(a,sys)-D(b,sys)).slice(0,3);
      for(const t of sorted)t.revealed=true;
      note(e,'Ancient Gate',sorted.length+' systems remembered','info');
    }
  }else if(o.kind==='gamble-loss'){
    if(o.hullDamage)s.hull=Math.max(0,s.hull-o.hullDamage);
    if(o.starlightLoss)burnStarlight(s,o.starlightLoss);
    note(e,siteName(),o.text,'gamble');
  }else if(o.kind==='gamble-win')note(e,siteName(),o.text,'gamble');
}
export function dockAtObservatory(e,sys,fromSurvey){
  const bankedNow=e.unbanked,s=e.ship,meaningful=bankedNow>0||s.starlight<STARLIGHT_CAP-30||s.hull<HULL_MAX-3;
  if(bankedNow>0)bankPointsAtObservatory(e);
  if(s.hull<HULL_MAX-3)e.counters.repairs++;
  e.refilled+=STARLIGHT_CAP-s.starlight;
  s.starlight=STARLIGHT_CAP;s.hull=HULL_MAX;e.dockedAt=sys.id;
  if(meaningful)note(e,'Observatory — '+sys.name,'banked '+F(bankedNow)+' · full','bank');
}
function applySurveyOutcome(e,outcome){
  const sys=outcome.system,c=e.counters;
  let setCompleted=false,ri=null;
  if(outcome.relicId!==null){
    ri=relicById(outcome.relicId);
    e.owned.add(outcome.relicId);c.relics++;
    setCompleted=ownedInSet(e.owned,ri.setId)===8;
    if(setCompleted)applySetBonus(e,ri.setId);
  }
  c.sets=completedSets(e.owned).length;
  const bonusValue=outcome.siteOutcome&&outcome.siteOutcome.bonusValue?outcome.siteOutcome.bonusValue:0;
  const scored=scoreDiscovery({system:sys,relicId:outcome.relicId,setCompleted,firstInSector:outcome.firstInSector,bonusValue,risk:riskTierFor(e,sys,hazardWarningFor(e))});
  scored.systemId=sys.id;
  e.unbanked+=scored.total;e.lastScore=scored;c.charted++;c.surveys++;
  e.met.add(sys.kindId);e.lastSurveyed=sys;e.surveySys=sys;
  if(ri){
    note(e,'Relic — '+ri.label,ri.setName+' '+setProgressText(e.owned,ri.setId)+' · +'+F(scored.total),'relic');
    if(setCompleted)note(e,ri.setName+' complete',ri.bonus+': '+ri.detail,'set');
  }else note(e,sys.name,outcome.kind.label+' charted · +'+F(scored.total),'survey');
  applySiteOutcome(e,outcome);
  if(outcome.fragment){e.fragment={systemId:outcome.fragment.systemId,distance:outcome.fragment.distance,t:0};note(e,'Chart fragment',SYS(e)[outcome.fragment.systemId].name+' revealed · '+outcome.fragment.distance+' px','fragment');}
  if(chartedInSector(e.chart,sys.sector)===9){const bonus=SECTOR_BONUS*(sys.sector+1);e.banked+=bonus;c.bankedPts+=bonus;note(e,sectorName(sys.sector)+' complete','+'+F(bonus)+' banked','sector');}
  advanceSolClock(e,'survey');
  e.burst=discoveryBurstFor(outcome,scored,ri?ri.label:null,ri?setProgressText(e.owned,ri.setId):null,F(scored.total));
  e.burst.t=0;refreshMedals(e);
}
export function completeExpedition(e,kind){
  if(e.endState)return;
  const c=e.counters;
  if(kind==='victory'){
    const bonus=e.unbanked+GRAND_ORRERY_BONUS;
    e.banked+=bonus;c.bankedPts+=bonus;e.unbanked=0;
    e.meta.bestScore=Math.max(e.meta.bestScore,e.banked);e.meta.bestMedals=Math.max(e.meta.bestMedals,e.medalCount);
    for(const kindId of e.met)if(!e.meta.met.includes(kindId))e.meta.met.push(kindId);
    note(e,'Grand Orrery assembled','72/72 systems · score '+F(e.banked),'victory');
  }
  if(kind==='victory'||kind==='alignment'){e.meta.expeditions++;c.expeditions=e.meta.expeditions;saveMetaProgress(e.meta);}
  e.endState={kind};e.confirm=false;refreshMedals(e);
}
export function acceptRescue(e){
  if(!e.endState||(e.endState.kind!=='stranded'&&e.endState.kind!=='wrecked'))return;
  const wrecked=e.endState.kind==='wrecked',result=applyRescue(e,wrecked),s=e.ship;
  const obs=nearShip(e,sys=>sys.siteId==='observatory');
  if(obs){s.x=obs.x;s.y=obs.y;obs.revealed=true;}
  s.vx=0;s.vy=0;s.starlight=RESCUE_STARLIGHT;
  if(wrecked)s.hull=RESCUE_HULL;
  e.endState=null;e.screen='chart';
  note(e,'Rescue tow','−'+F(result.loss)+' banked · unbanked lost','rescue');
  refreshMedals(e);
}
function driftCanReachRefuel(e){
  let x=e.ship.x,y=e.ship.y,vx=e.ship.vx,vy=e.ship.vy;
  const dt=0.25;
  for(let step=0;step<240;step++){
    for(const z of e.hazards){
      if(Math.hypot(z.x-x,z.y-y)>z.radius)continue;
      if(z.kindId==='gravity-reef'){const dx=z.x-x,dy=z.y-y,dist=Math.max(40,Math.hypot(dx,dy));vx+=(dx/dist)*34*dt;vy+=(dy/dist)*34*dt;}
      else if(z.kindId==='the-stillness'){const k=Math.max(0,1-dt*1.9);vx*=k;vy*=k;}
      else if(z.kindId==='hull-leeches'){const k=Math.max(0,1-dt*0.85);vx*=k;vy*=k;}
    }
    x+=vx*dt;y+=vy*dt;
    if(x<24||x>4376)vx=0;
    if(y<24||y>1776)vy=0;
    x=Math.max(24,Math.min(4376,x));y=Math.max(24,Math.min(1776,y));
    if(Math.hypot(vx,vy)<30){vx*=Math.max(0,1-dt*0.9);vy*=Math.max(0,1-dt*0.9);}
    const refuel=nearestSystem(e.chart,x,y,isRefuelSite);
    if(refuel&&Math.hypot(refuel.x-x,refuel.y-y)<=DOCK_RANGE)return true;
    if(Math.hypot(vx,vy)<1.5)break;
  }
  return false;
}
function updateContextPrompt(e){
  if(e.endState){e.prompt=e.endState.kind==='victory'?'The Grand Orrery turns. R — new run':'ENTER — rescue · R — restart';return;}
  if(e.survey){e.prompt=e.survey.paused?'Survey paused — hold E':'SURVEYING '+SYS(e)[e.survey.systemId].name+'…';return;}
  const t=surveyTargetFor(e);
  if(t){e.prompt='HOLD E — SURVEY '+t.name;return;}
  if(e.ship.starlight<400){e.prompt='STARLIGHT LOW — find a cache';return;}
  e.prompt=SYS(e).some(sys=>sys.revealed&&!sys.charted)?'Fly to a revealed system · SPACE scans':'SPACE — scan for systems';
}
export function tickExpedition(e,dt,controls){
  const input=controls||{},s=e.ship,c=e.counters;
  e.time+=dt;if(e.endState){updateContextPrompt(e);return e;}
  if(input.scan){
    const outcome=castScanPulse(e,blindZonesOf(e));
    if(outcome.cast){
      c.scans++;advanceSolClock(e,'scan');
      for(const z of e.hazards)if(Math.hypot(z.x-s.x,z.y-s.y)<=e.scan.radius+z.radius*0.4)z.revealed=true;
      playBlip(e,880,0.12);
    }
  }
  updateScanPulse(e,dt);
  const tx=input.thrustX||0,ty=input.thrustY||0;
  if(input.brake)brakeToHold(s,dt);
  else if(tx!==0||ty!==0)applyThrust(s,tx,ty,dt,{boost:input.boost,burnFactor:e.bonuses.thrustBurnFactor});
  else{s.thrusting=false;s.braking=false;}
  driftShip(s,dt);const he=updateHazards(e,dt);
  if(he.weatheredNow.length>0){c.weathered+=he.weatheredNow.length;for(const z of he.weatheredNow)note(e,'Weathered '+z.kindId.replace(/-/g,' '),'hazard cleared','hazard');}
  if(he.sprung)note(e,'Pirate beacon!','false cache — 150 taken','hazard');
  const sector=sectorOfPoint(s.x,s.y);
  if(!e.entered.has(sector)){e.entered.add(sector);c.deepSector=Math.max(c.deepSector,sector+1);advanceSolClock(e,'sector');note(e,'Entered '+sectorName(sector),'SOL '+e.sol,'sector');}
  const obs=nearShip(e,sys=>sys.siteId==='observatory'&&sys.charted);
  if(obs&&D(obs,s)<=DOCK_RANGE){if(e.dockedAt!==obs.id||e.unbanked>0||s.starlight<STARLIGHT_CAP||s.hull<HULL_MAX){dockAtObservatory(e,obs,false);playBlip(e,660,0.15);}}
  else e.dockedAt=null;
  if(s.starlight<100)e.lowFuel=true;
  if(e.lowFuel&&s.starlight>=100){c.closeCalls++;e.lowFuel=false;}
  e.zeroTime=s.starlight<=0?e.zeroTime+dt:0;const target=surveyTargetFor(e);
  if(input.surveyHeld&&target){
    e.surveySys=target;
    if(surveySite(e,target,dt,true,he.damaged).complete){applySurveyOutcome(e,completeSurvey(e,target,createSeededRandom(deriveSeed(e.seed,'survey-'+c.surveys))));playBlip(e,990,0.18);}
  }else if(e.survey)surveySite(e,SYS(e)[e.survey.systemId],dt,false,he.damaged);
  if(e.survey&&e.survey.progress>0)e.screen='survey';
  else if(e.screen==='survey'&&!e.burst)e.screen='chart';
  if(e.burst){e.burst.t+=dt;if(e.burst.t>8)e.burst=null;}
  if(e.fragment){e.fragment.t+=dt;if(e.fragment.t>12)e.fragment=null;}
  if(c.charted>=STAR_SYSTEM_COUNT)completeExpedition(e,'victory');
  else if(s.hull<=0)completeExpedition(e,'wrecked');
  else if(e.sol>=SOL_DEADLINE)completeExpedition(e,'alignment');
  else if(s.starlight<=0&&((shipSpeed(s)<STRANDED_SPEED&&!driftCanReachRefuel(e))||e.zeroTime>20))completeExpedition(e,'stranded');
  refreshMedals(e);updateContextPrompt(e);return e;
}
export function drawFrame(ctx,e){
  const region=mainRegionFor(e);
  ctx.fillStyle='#e9d9b4';ctx.fillRect(0,0,1280,720);
  if(e.screen==='starmap')drawStarMap(ctx,e,region);
  else if(e.screen==='atlas')drawWorldAtlas(ctx,e,region);
  else if(e.screen==='survey'){
    drawSurveyCloseUp(ctx,e,region);
    drawLiveChartInset(ctx,e,region.x+region.w-376,region.y+12,360,220);
    drawNextUpgradePanel(ctx,e,region.x+region.w-376,region.y+244,360);
    const surveySys=e.surveySys||e.lastSurveyed;
    if(surveySys&&e.lastScore&&e.lastScore.systemId===surveySys.id){ctx.font='700 22px system-ui, sans-serif';ctx.fillStyle='#2e2620';ctx.textAlign='left';ctx.fillText(e.lastScore.mathText,region.x+region.w-376,region.y+342);}
  }else{
    e.camera=drawStarChart(ctx,e,region);drawScanChip(ctx,e,region);
    if(e.routeCmp){drawRoutePanel(ctx,e,region.x+region.w-452,region.y+12,436);drawNextUpgradePanel(ctx,e,region.x+region.w-452,region.y+188,436);}
    if(sectorOfPoint(e.ship.x,e.ship.y)===7)drawOrreryAssembly(ctx,e,region.x+12,region.y+12,430,150);
  }
  if(e.screen==='chart'||e.screen==='survey')drawDiscoveryBurst(ctx,e,region);
  drawHudFrame(ctx,e);
  if(e.overlay==='pause')drawPauseOverlay(ctx,e);if(e.overlay==='help')drawHelpOverlay(ctx,e);
  if(e.endState)drawEndOverlay(ctx,e);
}
let audio=null;
export function playBlip(e,frequency,seconds){
  if(e.muted||typeof window==='undefined'||!audio)return;
  try{
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.frequency.value=frequency;osc.type='sine';
    gain.gain.setValueAtTime(0.08,audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+seconds);
    osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+seconds);
  }catch{/* Audio is decoration; silence is always acceptable. */}
}
export function ensureAudio(){
  if(audio||typeof window==='undefined')return;
  try{
    const AudioCtor=window.AudioContext||window.webkitAudioContext;
    if(AudioCtor)audio=new AudioCtor();
  }catch{audio=null;}
}
export function autopilotStep(e,options){
  const o=options||{};
  if(o.flyTarget)steerToward(e.ship,o.flyTarget.x,o.flyTarget.y,AUTO_STEP,{boost:o.boost,burnFactor:e.bonuses.thrustBurnFactor,arrive:o.arrive});
  tickExpedition(e,AUTO_STEP,{scan:Boolean(o.scan),surveyHeld:Boolean(o.surveyHeld)});
}
export function flyTo(e,x,y,options){
  const o=options||{},s=e.ship;
  const arrive=o.arrive||40,maxSteps=o.maxSteps||1500,hullFloor=o.hullFloor||0,waypoints=routeWaypoints(e,x,y);
  let steps=0;
  for(const wp of waypoints){
    let bestDist=D(wp,s),stallSteps=0;
    while(steps<maxSteps){
      const dist=D(wp,s),finalLeg=wp===waypoints[waypoints.length-1];
      if(finalLeg&&dist<=arrive&&shipSpeed(s)<40)break;
      if(!finalLeg&&dist<=70)break;
      if(e.endState)break;
      if(hullFloor>0&&s.hull<hullFloor)return false;
      if(s.starlight<150&&dist>260)return false;
      if(dist<bestDist-24){bestDist=dist;stallSteps=0;}
      else{stallSteps++;if(stallSteps>270)return false;}
      autopilotStep(e,{flyTarget:wp,arrive:finalLeg?arrive:70,boost:o.boost});steps++;
    }
  }
  return Math.hypot(x-s.x,y-s.y)<=arrive+30;
}
export function routeWaypoints(e,x,y){
  // Direct flight is the norm; only the meridian endgame avoids observatories.
  if(!e.avoidObs)return[{x,y}];
  const zones=SYS(e).filter(sys=>sys.siteId==='observatory'&&sys.charted);
  const from={x:e.ship.x,y:e.ship.y},to={x,y};
  const dx=to.x-from.x,dy=to.y-from.y,lenSq=dx*dx+dy*dy;
  if(lenSq===0)return[to];
  for(const z of zones){
    const t=Math.max(0,Math.min(1,((z.x-from.x)*dx+(z.y-from.y)*dy)/lenSq));
    if(Math.hypot(z.x-(from.x+dx*t),z.y-(from.y+dy*t))<370&&t>0.08&&t<0.92){
      const len=Math.sqrt(lenSq);
      let side=((z.x-from.x)*dy-(z.y-from.y)*dx)>0?-1:1;
      const makeWp=()=>({x:z.x+(-dy/len)*side*560,y:z.y+(dx/len)*side*560});
      let wp=makeWp();
      if(zones.some(other=>D(other,wp)<290)){side=-side;wp=makeWp();}
      return[wp,to];
    }
  }
  return[to];
}
export function surveyApproachPoints(e,sys){
  const scored=[];
  for(let i=0;i<10;i++){
    const angle=(i/10)*Math.PI*2,cand={x:sys.x+Math.cos(angle)*78,y:sys.y+Math.sin(angle)*78};
    let score=-D(cand,e.ship)*0.02;
    for(const z of e.hazards){
      const dist=D(z,cand),kind=hazardKindById(z.kindId);
      if(kind&&kind.hullRate>0)score-=dist<z.radius?1000:dist<z.radius+25?150:0;
      else if((z.kindId==='gravity-reef'||z.kindId==='the-stillness'||z.kindId==='hull-leeches')&&dist<z.radius)score-=80;
    }
    scored.push({x:cand.x,y:cand.y,score});
  }
  return scored.sort((a,b)=>b.score-a.score);
}
export function scanNow(e){
  autopilotStep(e,{scan:true});
  for(let i=0;i<45;i++)autopilotStep(e,{});
}
export function surveyNow(e,sys){
  const s=e.ship;
  if(!sys.revealed){
    flyTo(e,sys.x,sys.y,{arrive:300,hullFloor:30});scanNow(e);
    if(!sys.revealed){flyTo(e,sys.x,sys.y,{arrive:60,hullFloor:30});scanNow(e);}
    if(!sys.revealed)return false;
  }
  const approaches=surveyApproachPoints(e,sys),ss=s.starlight;
  let ai=0,ap=approaches[0],guard=0,stalled=0,lastProgress=-1;
  flyTo(e,ap.x,ap.y,{arrive:20,hullFloor:30});
  while(!sys.charted&&guard<2600&&!e.endState){
    if(s.hull<50||ss-s.starlight>380)return false;
    if(guard%60===59){const w=hazardWarningFor(e);if(w&&w.inside&&w.kind.hullRate>0)flyTo(e,ap.x,ap.y,{arrive:20,hullFloor:30});}
    autopilotStep(e,{surveyHeld:true,flyTarget:ap,arrive:8});
    const progress=e.survey&&e.survey.systemId===sys.id?e.survey.progress:0;
    if(progress>lastProgress+0.001){lastProgress=progress;stalled=0;}
    else if(++stalled>110&&ai<approaches.length-1){ai++;ap=approaches[ai];flyTo(e,ap.x,ap.y,{arrive:20,hullFloor:30});stalled=0;lastProgress=-1;}
    guard++;
  }
  return sys.charted;
}

export function dockNow(e){
  const chartedObs=nearShip(e,sys=>sys.siteId==='observatory'&&sys.charted),anyObs=nearShip(e,sys=>sys.siteId==='observatory');
  const cand=chartedObs&&anyObs&&chartedObs.id!==anyObs.id?(D(chartedObs,e.ship)<D(anyObs,e.ship)+1600?[chartedObs,anyObs]:[anyObs,chartedObs]):anyObs?[anyObs]:[];
  for(const obs of cand){
    if(!obs.charted)surveyNow(e,obs);if(!obs.charted)continue;
    flyTo(e,obs.x,obs.y,{arrive:30});
    for(let i=0;i<10&&e.dockedAt!==obs.id;i++)autopilotStep(e,{});
    if(e.dockedAt===obs.id)return true;
  }
  return false;
}
export function refuelNow(e){
  const refuel=nearShip(e,isRefuelSite);
  if(!refuel)return false;
  return refuel.siteId==='observatory'?dockNow(e):surveyNow(e,refuel)||dockNow(e);
}
export function readCounters(e){
  refreshMedals(e);
  const rank=expeditionRankFor(e),c=e.counters;
  return{systems:c.charted,sol:e.sol,starlight:Math.round(e.ship.starlight),hull:Math.round(e.ship.hull),relics:c.relics,medals:e.medalCount,met:e.met.size,banked:e.banked,unbanked:e.unbanked,rankIndex:rank.index,rankName:rank.name,scans:c.scans,sector:sectorOfPoint(e.ship.x,e.ship.y),endState:e.endState?e.endState.kind:null};
}
// Casual policy: scan each cluster, survey the nearest revealed system,
// refuel at the nearest cache or observatory, bank before the pile grows.
export function playCasual(e,options){
  const o=options||{},s=e.ship,c=e.counters;
  const targetSystems=o.targetSystems||STAR_SYSTEM_COUNT,refuel=o.refuel!==false,bankAt=o.bankThreshold||240000,refuelAt=o.refuelThreshold||1100;
  const avoid=new Map();
  const isAvoided=sys=>avoid.has(sys.id)&&c.charted<avoid.get(sys.id)+3;
  const pick=extra=>nearShip(e,sys=>sys.revealed&&!sys.charted&&!isAvoided(sys)&&(refuel||!isRefuelSite(sys))&&(!extra||extra(sys))&&(!o.spareSectorCompletion||sys.sector<2||chartedInSector(e.chart,sys.sector)<8));
  let guard=0,lastSystems=-1;
  while(c.charted<targetSystems&&!e.endState&&guard<240){
    if(c.charted!==lastSystems){lastSystems=c.charted;guard=0;}
    guard++;
    if(!refuel&&s.starlight<220){
      for(let attempt=0;attempt<8&&!e.endState&&s.starlight>0;attempt++){const goal=nearShip(e,sys=>!sys.charted&&!isRefuelSite(sys));if(!goal)break;surveyNow(e,goal);}
      let burnSteps=0;
      while(!e.endState&&s.starlight>0&&burnSteps<2400){const farthest=SYS(e).filter(sys=>!sys.charted).sort((a,b)=>D(b,s)-D(a,s))[0];if(!farthest)break;autopilotStep(e,{flyTarget:{x:farthest.x,y:farthest.y},boost:true});burnSteps++;}
      for(let step=0;step<750&&!e.endState;step++)autopilotStep(e,{});
      break;
    }
    if(refuel&&s.hull<70&&dockNow(e))continue;
    if(refuel&&s.starlight<refuelAt&&refuelNow(e))continue;
    if(refuel&&e.unbanked>bankAt&&dockNow(e))continue;
    if(s.hull<(refuel?55:68)){
      const shrine=nearShip(e,sys=>sys.siteId==='pilgrim-shrine'&&!sys.charted&&!isAvoided(sys));
      if(shrine){if(surveyNow(e,shrine))continue;avoid.set(shrine.id,c.charted);}
      else if(refuel){dockNow(e);continue;}
    }
    let target=pick(sys=>e.hazards.every(z=>D(z,sys)>z.radius+30));if(!target)target=pick(null);
    if(!target&&avoid.size>0){avoid.clear();target=pick(null);}
    if(!target){
      scanNow(e);target=pick(null);
      if(!target){
        const unrevealed=nearShip(e,sys=>!sys.revealed&&!isAvoided(sys));
        if(!unrevealed)break;
        flyTo(e,unrevealed.x,unrevealed.y,{arrive:60});scanNow(e);
        if(!unrevealed.revealed)avoid.set(unrevealed.id,c.charted);
        continue;
      }
    }
    plotCourse(e,target.x,target.y);if(!surveyNow(e,target)&&!e.endState){avoid.set(target.id,c.charted);if(refuel)dockNow(e);}
  }
  return readCounters(e);
}
export function runAutopilot(seed){
  const results=[],A=(condition,message)=>{if(!condition)throw new Error(message);};
  const meta={bestScore:0,expeditions:0,met:[],bestMedals:0};
  let e=startExpedition(seed,meta),firstTarget=null;
  const steps=[
    ()=>{A(SYS(e).length===72&&e.ship.starlight===2400&&e.sol===1,'launch state');return'72 systems, SOL 1';},
    ()=>{scanNow(e);A(Math.round(e.ship.starlight)===2310,'starlight '+e.ship.starlight);A(e.scan&&e.scan.revealedCount>=3,'revealed '+(e.scan&&e.scan.revealedCount));return e.scan.revealedCount+' revealed, −90 starlight';},
    ()=>{
      firstTarget=nearShip(e,sys=>sys.revealed&&!sys.charted&&sys.id!==e.chart.homeSystemId&&sys.siteId!=='observatory');
      A(firstTarget,'no target');const sb=e.ship.starlight,driftBefore=e.ship.drift;
      flyTo(e,firstTarget.x,firstTarget.y,{arrive:34});
      A(D(firstTarget,e.ship)<=110&&e.ship.starlight<sb&&e.ship.drift>driftBefore,'flight failed');
      return'arrived '+firstTarget.name+', spent '+Math.round(sb-e.ship.starlight);
    },
    ()=>{
      const solBefore=e.sol;surveyNow(e,firstTarget);
      A(e.counters.charted===1&&e.log.length>=2&&e.unbanked>0,'survey failed');
      A(e.lastScore&&e.lastScore.total===e.lastScore.value*e.lastScore.depth*e.lastScore.risk,'math mismatch');
      A(e.sol>solBefore,'SOL stuck');return'charted 1/72, unbanked '+F(e.unbanked)+', SOL '+e.sol;
    },
    ()=>{const sb=e.ship.starlight;dockNow(e);A(e.ship.starlight>sb&&e.unbanked===0&&e.banked>0,'banking failed');return'banked '+F(e.banked)+', starlight '+Math.round(e.ship.starlight);},
    ()=>{
      const solBefore=e.sol,scansBefore=e.scansTotal,surveysBefore=e.counters.surveys;
      const goal=nearShip(e,sys=>sys.sector===1);
      A(goal,'no sector II');const comparison=compareRoutes(e,goal.id);
      A(comparison,'no comparison');
      const predicted=comparison.routeB.cost,sb=e.ship.starlight,refilledBefore=e.refilled;
      scanNow(e);flyTo(e,goal.x,goal.y,{arrive:40});
      const burned=sb+(e.refilled-refilledBefore)-e.ship.starlight;
      A(sectorOfPoint(e.ship.x,e.ship.y)>=1,'sector stuck');
      A(e.sol-solBefore-(e.counters.surveys-surveysBefore)-Math.floor(e.scansTotal/3)+Math.floor(scansBefore/3)>=1,'sector SOL missing');
      const ratio=burned/predicted;
      A(ratio>0.82&&ratio<1.22,'route off: predicted '+predicted+' burned '+Math.round(burned));
      return'Sector II, predicted '+predicted+' burned '+Math.round(burned);
    },
    ()=>{
      let nz=null,nd=Infinity;
      for(const z of e.hazards){const dist=D(z,e.ship);if(dist<nd){nd=dist;nz=z;}}
      flyTo(e,nz.x,nz.y,{arrive:60});const w=hazardWarningFor(e);
      A(w&&w.distance>=0,'banner inactive');
      const hb=e.ship.hull,sb=e.ship.starlight,vb=shipSpeed(e.ship);
      for(let i=0;i<60;i++)autopilotStep(e,{});
      A(e.ship.hull<hb||e.ship.starlight<sb||shipSpeed(e.ship)<vb||nz.revealed,'no effect');
      flyTo(e,SYS(e)[e.chart.homeSystemId].x,SYS(e)[e.chart.homeSystemId].y,{arrive:200});
      return w.kind.name+' banner '+w.distance+' px, effect applied';
    },
    ()=>{
      const spot=SYS(e).filter(sys=>sys.sector>=5)
        .sort((a,b)=>{const ra=nearestSystem(e.chart,a.x,a.y,isRefuelSite),rb=nearestSystem(e.chart,b.x,b.y,isRefuelSite);return(rb?D(rb,b):9999)-(ra?D(ra,a):9999);})[0];
      flyTo(e,spot.x,spot.y,{arrive:60});
      burnStarlight(e.ship,e.ship.starlight);
      for(let i=0;i<600&&!e.endState;i++)autopilotStep(e,{});
      A(e.endState&&e.endState.kind==='stranded','not stranded: '+(e.endState&&e.endState.kind));
      acceptRescue(e);
      const obs=nearShip(e,sys=>sys.siteId==='observatory');
      A(D(obs,e.ship)<5&&e.unbanked===0&&e.ship.starlight===RESCUE_STARLIGHT,'rescue failed');
      return'stranded, rescued to '+obs.name;
    },
    ()=>{
      const winExp=startExpedition(seed,meta),winTrace=playCasual(winExp,{targetSystems:72});
      A(winExp.endState&&winExp.endState.kind==='victory','no victory: '+JSON.stringify(winTrace));
      A(winTrace.sol<=110,'casual SOL '+winTrace.sol);
      const rank=expeditionRankFor(winExp);
      A(rank.index>=6,'rank too low: '+rank.name);
      const dryExp=startExpedition(seed,meta),dryTrace=playCasual(dryExp,{targetSystems:72,refuel:false});
      A(dryExp.endState&&dryExp.endState.kind==='stranded','no-refuel: '+JSON.stringify(dryTrace));
      A(dryTrace.systems<72,'no-refuel completed');e=winExp;
      return'victory SOL '+winTrace.sol+', banked '+F(winTrace.banked)+', rank '+rank.name+'; no-refuel stranded '+dryTrace.systems+'/72';
    },
    ()=>{
      const cb=e.meta.expeditions,fresh=startExpedition(seed,e.meta);
      A(fresh.counters.charted===0&&fresh.sol===1,'not reset');
      A(fresh.meta.expeditions===cb&&cb>=1,'meta lost');e=fresh;
      return'fresh, meta retained ('+cb+')';
    },
  ];
  steps.forEach((fn,index)=>{
    const number=index+1;
    try{const detail=fn();results.push({number,pass:true,detail});console.log('AUTOPILOT '+number+' PASS'+(detail?' — '+detail:''));}
    catch(err){results.push({number,pass:false,detail:String(err&&err.message?err.message:err)});console.log('AUTOPILOT '+number+' FAIL — '+results[results.length-1].detail);}
  });
  const passed=results.filter(r=>r.pass).length;
  console.log('AUTOPILOT DONE '+passed+'/10');
  return{exp:e,results,passed};
}
function restoreExpedition(save){
  const e=startExpedition(save.seed);
  e.sol=save.sol;e.scansTotal=save.scansTotal;e.banked=save.banked;e.unbanked=save.unbanked;
  Object.assign(e.ship,save.ship);e.counters=Object.assign(emptyCounters(),save.counters);
  e.owned=new Set(save.owned);e.log=save.log||[];
  save.systems.forEach((saved,index)=>{const sys=SYS(e)[index];Object.assign(sys,saved);if(saved.charted)e.met.add(sys.kindId);});
  save.hazards.forEach((saved,index)=>{if(e.hazards[index])Object.assign(e.hazards[index],saved);});
  for(const setId of completedSets(e.owned))applySetBonus(e,setId);
  e.entered=new Set([0,sectorOfPoint(e.ship.x,e.ship.y)]);
  refreshMedals(e);return e;
}
function mirrorHudToDom(e){
  const gauge=document.getElementById('starlight-gauge'),clock=document.getElementById('sol-clock'),logPanel=document.getElementById('discovery-log');
  if(gauge)gauge.textContent='STARLIGHT (FUEL) '+Math.round(e.ship.starlight);
  if(clock)clock.textContent='SOL '+e.sol+' · ALIGNMENT IN '+(SOL_DEADLINE-e.sol)+' SOLS';
  if(logPanel)logPanel.textContent=e.log.slice(-3).map(entry=>entry.title+' — '+entry.detail).join(' · ');
}
function handleLiveKeys(e,input){
  if(consumePressed(input,'KeyM')){cycleScreen(e);clearClicks(input);}
  if(consumePressed(input,'KeyH'))e.overlay=e.overlay==='help'?null:'help';
  if(consumePressed(input,'KeyP')){e.overlay=e.overlay==='pause'?null:'pause';e.confirm=false;}
  if(consumePressed(input,'Escape')){if(e.overlay){e.overlay=null;e.confirm=false;}else e.overlay='pause';}
  if(consumePressed(input,'KeyN'))e.muted=!e.muted;if(consumePressed(input,'Enter')&&e.endState)acceptRescue(e);
  if(consumePressed(input,'KeyR')&&(e.overlay==='pause'||e.endState)){
    if(e.confirm){Object.assign(e,startExpedition(e.seed,e.meta));e.overlay=null;clearExpedition();}
    else e.confirm=true;
  }
}
function boot(){
  const canvas=document.getElementById('orrery-chart'),ctx=canvas.getContext('2d');
  const params=new URLSearchParams(window.location.search);
  const seed=params.has('seed')?Number(params.get('seed')):DEFAULT_SEED;
  const shot=params.get('shot');
  if(shot){runShotScene(shot,seed,ctx);return;}
  if(params.get('autopilot')){const outcome=runAutopilot(seed);drawFrame(ctx,outcome.exp);window.__autopilotResults=outcome.results;markShotReady();return;}
  const save=loadExpedition();
  const e=save&&save.seed===seed?restoreExpedition(save):startExpedition(seed);
  const input=createInput(canvas);
  window.addEventListener('keydown',ensureAudio,{once:true});
  window.addEventListener('mousedown',ensureAudio,{once:true});
  let lastTime=performance.now(),accumulator=0;
  const frame=now=>{
    const elapsed=Math.min(0.25,(now-lastTime)/1000);
    lastTime=now;handleLiveKeys(e,input);
    const click=consumePlotClick(input);
    if(click&&!e.overlay&&!e.endState&&(e.screen==='chart'||e.screen==='survey')){
      const camera=e.camera||{x:e.ship.x,y:e.ship.y,viewX:0,viewY:112,viewW:952,viewH:488};
      const aim=aimPointFromMouse({mouse:click},camera);
      plotCourse(e,aim.worldX,aim.worldY);
      if(e.course&&e.course.systemId!==null)e.routeCmp=compareRoutes(e,e.course.systemId);
    }
    if(!e.overlay){
      accumulator+=elapsed;
      let steps=0;
      while(accumulator>=SIM_STEP&&steps<8){
        const thrust=readThrustKeys(input);
        tickExpedition(e,SIM_STEP,{thrustX:thrust.x,thrustY:thrust.y,boost:isHeld(input,'ShiftLeft')||isHeld(input,'ShiftRight'),brake:isHeld(input,'KeyX'),surveyHeld:isHeld(input,'KeyE'),scan:consumePressed(input,'Space')});
        accumulator-=SIM_STEP;steps++;
      }
      if(steps===8)accumulator=0;
    }
    clearPressed(input);e.saveT+=elapsed;
    if(e.saveT>5&&!e.endState){e.saveT=0;saveExpedition(e);}
    drawFrame(ctx,e);mirrorHudToDom(e);requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
  else boot();
}
export function runShotScene(scene,seed,ctx){
  const e=scene==='survey'?stageSurveyCloseUp(seed):scene==='atlas'?stageAtlas(seed):scene==='meridian'?stageMeridianEndgame(seed):stageCoverScan(seed);
  drawFrame(ctx,e);
  window.__stagingTrace=readCounters(e);
  console.log('STAGING '+scene+' seed '+seed+' '+JSON.stringify(window.__stagingTrace));
  const finish=()=>{drawFrame(ctx,e);requestAnimationFrame(()=>{drawFrame(ctx,e);markShotReady();});};
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(finish);
  else finish();
}
