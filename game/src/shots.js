// Staged screenshot scenes: honest scripted play through the game's own functions; counters read, never assigned.
import { STAR_SYSTEM_COUNT } from './config.js';
import { nearestSystem } from './star-chart.js';
import { hazardKindById, hazardWarningFor } from './hazards.js';
import { compareRoutes, plotCourse } from './route-planner.js';
import { ownedInSet, relicById } from './relics.js';
import { discoveryValue } from './score.js';
import { autopilotStep, dockNow, flyTo, playCasual, refuelNow, scanNow, setScreen, startExpedition, surveyNow, tickExpedition } from './main.js';

const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const SYS=e=>e.chart.systems;
const uncharted=e=>SYS(e).filter(sys=>!sys.charted);
const chartedIn=(e,sector)=>SYS(e).filter(sys=>sys.sector===sector&&sys.charted).length;
const noSetCompletion=(e,sys)=>sys.relicId===null||ownedInSet(e.owned,relicById(sys.relicId).setId)<=5;
const zoneEdge=(e,sys)=>Math.min(...e.hazards.map(z=>D(z,sys)-z.radius));

export function markShotReady(){window.__shotReady=true;}
function freshMeta(){return{bestScore:0,expeditions:0,met:[],bestMedals:0};}
function avoidSet(e){if(!e.stagingAvoid)e.stagingAvoid=new Set();return e.stagingAvoid;}
function plotCourseTo(e,systemId){
  const sys=SYS(e)[systemId];
  plotCourse(e,sys.x,sys.y);
  return e.routeCmp=compareRoutes(e,systemId);
}
function advanceSeconds(e,seconds){for(let i=0,n=Math.round(seconds*30);i<n;i++)autopilotStep(e,{});}
function advanceScanTo(e,fraction){let guard=0;while(e.scan&&e.scan.t<1.2*fraction&&guard<200){autopilotStep(e,{});guard++;}}
function surveyPick(e,filter){
  const avoid=avoidSet(e);
  for(let attempt=0;attempt<4;attempt++){
    const target=nearestSystem(e.chart,e.ship.x,e.ship.y,sys=>!avoid.has(sys.id)&&filter(sys));
    if(!target)return false;
    if(surveyNow(e,target))return true;
    avoid.add(target.id);
  }
  return false;
}
const surveyOrdinary=(e,spare)=>surveyPick(e,sys=>!sys.charted&&sys.relicId===null&&sys.siteId!=='observatory'&&(!spare||sys.sector<2||chartedIn(e,sys.sector)<8));
const surveyShrine=e=>surveyPick(e,sys=>!sys.charted&&sys.siteId==='pilgrim-shrine');
function findRelicTarget(e){
  const relics=SYS(e).filter(sys=>!sys.charted&&sys.relicId!==null&&(sys.sector<2||chartedIn(e,sys.sector)<8));
  relics.sort((a,b)=>a.sector-b.sector);
  return relics[0]||null;
}
function scanBurn(e,target,maxScans){
  let guard=0;
  while(e.ship.starlight>target&&guard<maxScans&&!e.endState){guard++;scanNow(e);}
}
function revealAndSurvey(e,target,plot){
  if(!target.revealed){flyTo(e,target.x,target.y,{arrive:240});scanNow(e);}
  if(plot)plotCourseTo(e,target.id);
  return surveyNow(e,target);
}
function thrustToward(e,x,y,steps,boost,stopAt){
  for(let i=0;i<steps&&!e.endState;i++){
    if(stopAt&&stopAt())break;
    const dx=x-e.ship.x,dy=y-e.ship.y,len=Math.hypot(dx,dy)||1;
    tickExpedition(e,1/30,{thrustX:dx/len,thrustY:dy/len,boost:Boolean(boost)});
  }
}
function nearestZone(e,filter){
  let zone=null,best=Infinity;
  for(const cand of e.hazards){if(filter&&!filter(cand))continue;const dist=D(cand,e.ship);if(dist<best){best=dist;zone=cand;}}
  return zone;
}
function weatherExtraZone(e){
  const zone=nearestZone(e,cand=>!cand.weathered);
  if(!zone)return;
  flyTo(e,zone.x,zone.y,{arrive:Math.round(zone.radius*0.5)});
  thrustToward(e,zone.x,zone.y,90,false,null);
  flyTo(e,zone.x+zone.radius+300,zone.y,{arrive:60});
}
function weatherHull(e,targetHull){
  for(let guard=0;e.ship.hull>targetHull&&guard<3&&!e.endState;guard++){
    const zone=nearestZone(e,cand=>cand.kindId==='solar-flare'||cand.kindId==='debris-shoal'||cand.kindId==='comet-swarm'||cand.kindId==='ion-storm');
    if(!zone)break;
    flyTo(e,zone.x,zone.y,{arrive:Math.round(zone.radius*0.4)});
    thrustToward(e,zone.x,zone.y,300,false,()=>e.ship.hull<=targetHull);
    flyTo(e,zone.x+zone.radius+260,zone.y,{arrive:60});
  }
}
function stageCoverExpedition(seed){
  const e=startExpedition(seed,freshMeta()),c=e.counters,s=e.ship;
  playCasual(e,{targetSystems:32,bankThreshold:160000,spareSectorCompletion:true});
  dockNow(e);
  let guard=0;
  while(c.charted<46&&guard<16){guard++;if(!surveyOrdinary(e,true))break;}
  guard=0;
  while(c.relics<22&&guard<5){
    guard++;
    const rt=findRelicTarget(e);
    if(!rt)break;
    if(e.unbanked>420000)dockNow(e);
    if(!rt.revealed){flyTo(e,rt.x,rt.y,{arrive:260});scanNow(e);}
    if(!surveyNow(e,rt))break;
  }
  guard=0;
  while(c.charted<57&&guard<20){
    guard++;
    if(s.hull<75||e.unbanked>420000)dockNow(e);
    const pool=SYS(e).filter(sys=>!sys.charted&&sys.siteId!=='observatory'&&!avoidSet(e).has(sys.id)&&(sys.sector<2||chartedIn(e,sys.sector)<8));
    const ordinary=pool.filter(sys=>sys.relicId===null);
    const metFirst=e.met.size>=44?0:1;
    let cands=(ordinary.length>0?ordinary:pool.filter(sys=>c.relics<33))
      .sort((a,b)=>(e.met.has(a.kindId)?metFirst:1-metFirst)-(e.met.has(b.kindId)?metFirst:1-metFirst)||(a.relicId===null?0:1)-(b.relicId===null?0:1)||a.sector-b.sector);
    if(cands.length===0){
      dockNow(e);
      cands=SYS(e).filter(sys=>!sys.charted&&sys.relicId===null).sort((a,b)=>a.sector-b.sector);
    }
    if(cands.length===0)break;
    if(!surveyNow(e,cands[0]))avoidSet(e).add(cands[0].id);
  }
  guard=0;
  while(e.sol<72&&s.starlight>1450&&guard<24){guard++;scanNow(e);}
  dockNow(e);if(s.hull>90)weatherHull(e,88);
  // High-value relic surveys rebuild the unbanked pile after the dock.
  const rebuildSurvey=()=>{
    const cands=SYS(e)
      .filter(sys=>!sys.charted&&sys.relicId!==null)
      .map(sys=>{
        const completing=ownedInSet(e.owned,relicById(sys.relicId).setId)===7;
        return{sys,estimate:(17600+(completing?35000:0))*(sys.sector+1),edge:zoneEdge(e,sys)};
      });
    const safe=cands.filter(en=>en.edge>150&&en.estimate>=210000&&en.estimate<=440000).sort((a,b)=>a.estimate-b.estimate)[0];
    const risky=cands.filter(en=>en.edge<=40&&en.estimate>=110000&&en.estimate<=230000).sort((a,b)=>a.estimate-b.estimate)[0];
    const pick=safe||risky||cands.sort((a,b)=>b.estimate-a.estimate)[0];
    return pick?surveyNow(e,pick.sys):false;
  };
  guard=0;
  while((e.unbanked<200000||e.unbanked>500000)&&guard<3){
    guard++;if(e.unbanked>500000)dockNow(e);
    if(!rebuildSurvey())break;
  }
  if(e.unbanked<200000)surveyOrdinary(e,false);
  scanBurn(e,1950,16);return e;
}
export function stageCoverScan(seed){
  const e=stageCoverExpedition(seed);
  const zone=nearestZone(e,null);
  if(zone)flyTo(e,zone.x,zone.y,{arrive:zone.radius+420});
  autopilotStep(e,{scan:true});
  advanceScanTo(e,0.7);
  for(let i=0;i<11;i++)tickExpedition(e,1/30,{thrustX:0.7,thrustY:-0.4,boost:false});
  setScreen(e,'chart');
  return e;
}
export function stageSurveyCloseUp(seed){
  const e=startExpedition(seed,freshMeta()),s=e.ship;
  playCasual(e,{targetSystems:40,bankThreshold:240000});
  dockNow(e);
  const near=filter=>nearestSystem(e.chart,s.x,s.y,filter);
  let cu=near(sys=>!sys.charted&&sys.revealed&&sys.relicId!==null&&sys.sector>=3&&noSetCompletion(e,sys));
  if(!cu)cu=near(sys=>!sys.charted&&sys.revealed&&sys.relicId!==null&&sys.sector>=3);
  if(!cu)cu=near(sys=>!sys.charted&&sys.revealed);
  if(cu)surveyNow(e,cu);
  for(let attempt=0;attempt<3&&e.unbanked<170000;attempt++)if(!surveyOrdinary(e,false))break;
  if(s.hull<74&&s.hull>=55)surveyShrine(e);
  if(s.hull<55){
    dockNow(e);
    for(let attempt=0;attempt<3&&e.unbanked<170000;attempt++)if(!surveyOrdinary(e,false))break;
  }
  if(s.starlight>2000)scanBurn(e,1650,20);
  if(s.hull<72&&s.hull>=55)surveyShrine(e);
  advanceSeconds(e,0.4);setScreen(e,'survey');
  return e;
}
export function stageAtlas(seed){
  const e=stageCoverExpedition(seed);
  advanceSeconds(e,0.3);setScreen(e,'atlas');
  return e;
}
export function stageMeridianEndgame(seed){
  const meta=freshMeta();
  for(let prior=0;prior<3;prior++)playCasual(startExpedition(seed,meta),{targetSystems:STAR_SYSTEM_COUNT,bankThreshold:240000});
  const e=startExpedition(seed,meta),c=e.counters,s=e.ship;
  playCasual(e,{targetSystems:64,bankThreshold:260000});
  let guard=0;
  while(c.charted<STAR_SYSTEM_COUNT-4&&guard<40&&!e.endState){
    guard++;
    const left=uncharted(e),sectorSeven=left.filter(sys=>sys.sector===7);
    const target=sectorSeven.length>2?sectorSeven[0]:(left.find(sys=>sys.sector!==7)||null);
    if(!target)break;
    if(e.unbanked>520000)dockNow(e);
    if(s.starlight<800)refuelNow(e);
    revealAndSurvey(e,target,true);
  }
  dockNow(e);
  guard=0;
  while(guard<2&&!e.endState){
    guard++;
    const obs=nearestSystem(e.chart,s.x,s.y,sys=>sys.siteId==='observatory'&&sys.charted);
    if(!obs)break;
    flyTo(e,obs.x+230,obs.y,{arrive:24});
    for(let i=0;i<24;i++)tickExpedition(e,1/30,{brake:true});
    let sg=0;
    while(s.starlight>=190&&sg<40&&!e.endState){sg++;scanNow(e);}
    if(s.starlight>=100)scanNow(e);
    dockNow(e);
  }
  guard=0;
  while(c.charted<STAR_SYSTEM_COUNT-2&&guard<8&&!e.endState){
    guard++;
    const left=uncharted(e).filter(sys=>sys.sector!==7),bySector=(a,b)=>a.sector-b.sector;
    let target=null;
    if(c.charted>=STAR_SYSTEM_COUNT-3&&e.unbanked<320000){
      target=left.filter(sys=>sys.relicId!==null&&ownedInSet(e.owned,relicById(sys.relicId).setId)===7).sort(bySector)[0]
        ||left.filter(sys=>sys.relicId!==null&&noSetCompletion(e,sys)).sort(bySector)[0]||null;
    }
    if(!target){
      const done=new Set(SYS(e).filter(sys=>sys.charted).map(sys=>sys.sector));
      target=left.filter(sys=>sys.relicId===null&&done.has(sys.sector)).sort(bySector)[0]
        ||left.filter(sys=>noSetCompletion(e,sys)).sort((a,b)=>zoneEdge(e,b)-zoneEdge(e,a)||a.sector-b.sector)[0]
        ||left[0]||uncharted(e)[0];
    }
    if(!target)break;
    revealAndSurvey(e,target,true);
    if(c.charted===STAR_SYSTEM_COUNT-3)dockNow(e);
  }
  if(s.hull>84)weatherExtraZone(e);
  if(s.hull>78)weatherExtraZone(e);
  if(s.hull>80)weatherHull(e,74);
  guard=0;
  while(e.sol<92&&s.starlight>700&&guard<24&&!e.endState){
    guard++;scanNow(e);
    if(guard%3===0){
      const leftNow=uncharted(e);
      if(leftNow.length>0)plotCourseTo(e,leftNow[leftNow.length-1].id);
    }
  }
  const left=uncharted(e).sort((a,b)=>D(a,s)-D(b,s));
  const nearer=left[0],farther=left[left.length-1];
  if(nearer)scanBurn(e,Math.max(800,Math.min(950,Math.round(800+D(nearer,s)*0.05))),24);
  if(farther)plotCourseTo(e,farther.id);
  if(nearer){
    e.avoidObs=true;
    const dx=s.x-nearer.x,dy=s.y-nearer.y,len=Math.hypot(dx,dy)||1;
    const ap={x:Math.max(70,Math.min(4330,nearer.x+(dx/len)*430)),y:Math.max(70,Math.min(1730,nearer.y+(dy/len)*430))};
    flyTo(e,ap.x,ap.y,{arrive:30});scanNow(e);
    thrustToward(e,nearer.x,nearer.y,16,true,null);
  }
  if(!hazardWarningFor(e)&&s.starlight>620){
    const zone=nearestZone(e,null);
    if(zone){
      flyTo(e,zone.x,zone.y,{arrive:zone.radius+260});
      if(nearer)thrustToward(e,nearer.x,nearer.y,10,false,null);
    }
  }
  setScreen(e,'chart');
  return e;
}
function weatherZoneSafely(e,zone){
  flyTo(e,zone.x,zone.y,{arrive:Math.round(zone.radius*0.5),hullFloor:55});
  thrustToward(e,zone.x,zone.y,40,false,()=>e.ship.hull<62);
  flyTo(e,zone.x+zone.radius+300,zone.y,{arrive:60,hullFloor:40});
}
export function stageCoverMeridian(seed){
  const meta=freshMeta();
  for(let prior=0;prior<3;prior++)playCasual(startExpedition(seed,meta),{targetSystems:STAR_SYSTEM_COUNT,bankThreshold:240000});
  const e=startExpedition(seed,meta),c=e.counters,s=e.ship;
  const FINALE=58,ROUTE_TARGET=32; // Willow Cradle held for the risky finale survey; Calder Cradle held uncharted as the last system, used only as the cover thrust heading — no route panel on the cover.
  const hold=new Set([FINALE,ROUTE_TARGET]);
  const avoid=new Set();
  let guard=0;
  while(c.charted<57&&guard<280&&!e.endState){
    guard++;
    if(e.unbanked>400000)dockNow(e);
    if(s.starlight<900)refuelNow(e);
    if(s.hull<65)dockNow(e);
    const target=nearestSystem(e.chart,s.x,s.y,sys=>!sys.charted&&!hold.has(sys.id)&&!avoid.has(sys.id));
    if(!target){if(avoid.size){avoid.clear();continue;}break;}
    if(!revealAndSurvey(e,target,true)){avoid.add(target.id);dockNow(e);}
  }
  dockNow(e);
  const zonesByDist=()=>e.hazards.filter(z=>!z.weathered).sort((a,b)=>D(a,s)-D(b,s));
  for(const zone of zonesByDist().filter(z=>hazardKindById(z.kindId).hullRate<=0)){if(e.endState)break;weatherZoneSafely(e,zone);}
  let damagingWeathered=0;
  for(const zone of zonesByDist().filter(z=>hazardKindById(z.kindId).hullRate>0)){
    if(e.endState||damagingWeathered>=3)break;
    if(s.hull<85)dockNow(e);
    weatherZoneSafely(e,zone);damagingWeathered++;
  }
  if(s.hull<70)dockNow(e);
  guard=0;
  while(e.sol<88&&guard<220&&!e.endState){
    guard++;
    scanNow(e);
    for(let i=0;i<25;i++)autopilotStep(e,{});
    if(guard%4===0){const left=SYS(e).filter(sys=>!sys.charted&&!hold.has(sys.id));if(left.length)plotCourseTo(e,left[guard%left.length].id);}
    if(s.starlight<600||s.hull<65)dockNow(e);
  }
  dockNow(e);
  const estimate=sys=>discoveryValue({system:sys,relicId:sys.relicId,setCompleted:sys.relicId!==null&&ownedInSet(e.owned,relicById(sys.relicId).setId)===7,firstInSector:false,bonusValue:0})*(sys.sector+1);
  guard=0;
  while(c.charted<70&&guard<16&&!e.endState){
    guard++;
    let cands=SYS(e).filter(sys=>!sys.charted&&!hold.has(sys.id)).sort((a,b)=>estimate(b)-estimate(a));
    if(!cands.length)break;
    if(e.unbanked===0){const obs=cands.find(sys=>sys.siteId==='observatory');if(obs)cands=[obs,...cands.filter(sys=>sys!==obs)];}
    else cands=cands.filter(sys=>sys.siteId!=='observatory');
    if(!cands.length)break;
    if(s.starlight<350){const cache=cands.find(sys=>sys.siteId==='cache');if(cache)cands=[cache,...cands.filter(sys=>sys!==cache)];}
    revealAndSurvey(e,cands[0],true);
  }
  guard=0;
  while(s.starlight>300&&e.sol<112&&guard<40&&!e.endState){
    guard++;
    const w=hazardWarningFor(e);
    if(w&&w.inside){
      const ox=s.x-w.zone.x,oy=s.y-w.zone.y,olen=Math.hypot(ox,oy)||1;
      flyTo(e,w.zone.x+(ox/olen)*(w.zone.radius+320),w.zone.y+(oy/olen)*(w.zone.radius+320),{arrive:40});
    }
    scanNow(e);
    for(let i=0;i<25;i++)autopilotStep(e,{});
  }
  const finale=SYS(e)[FINALE];
  let zone=null,bestDist=Infinity;
  for(const cand of e.hazards){const dist=D(cand,finale);if(dist<bestDist){bestDist=dist;zone=cand;}}
  const ring=78,want=zone.radius+20;
  const cosT=Math.max(-1,Math.min(1,(bestDist*bestDist+ring*ring-want*want)/(2*bestDist*ring)));
  const baseAng=Math.atan2(zone.y-finale.y,zone.x-finale.x),off=Math.acos(cosT);
  const density=(cx,cy)=>SYS(e).filter(sys=>Math.abs(sys.x-cx)<=476&&Math.abs(sys.y-cy)<=244).length;
  const pA={x:finale.x+Math.cos(baseAng+off)*ring,y:finale.y+Math.sin(baseAng+off)*ring};
  const pB={x:finale.x+Math.cos(baseAng-off)*ring,y:finale.y+Math.sin(baseAng-off)*ring};
  const rp=density(pA.x,pA.y)>=density(pB.x,pB.y)?pA:pB;
  if(!finale.revealed){flyTo(e,finale.x,finale.y,{arrive:300});scanNow(e);}
  flyTo(e,rp.x,rp.y,{arrive:20});
  // Plot to the finale so surveying the plotted target clears the course and route panels on arrival.
  plotCourseTo(e,FINALE);
  guard=0;
  if(s.hull>=50){while(!finale.charted&&guard<900&&!e.endState){guard++;autopilotStep(e,{surveyHeld:true,flyTarget:rp,arrive:8});if(s.hull<45)break;}}
  if(!finale.charted&&!e.endState)surveyNow(e,finale);
  // V1 scan framing at the meridian endgame: the ship holds west of Willow Cradle so labelled
  // planets clear the scan chip (top-right) and the relic banner (bottom centre), with the scan
  // ring as the one mechanic callout and thrust toward Calder Cradle, the last uncharted system.
  flyTo(e,1480,1375,{arrive:24});
  autopilotStep(e,{scan:true});
  advanceScanTo(e,0.7);
  const rt=SYS(e)[ROUTE_TARGET];
  const dx=rt.x-s.x,dy=rt.y-s.y,len=Math.hypot(dx,dy)||1;
  for(let i=0;i<11;i++)tickExpedition(e,1/30,{thrustX:dx/len,thrustY:dy/len,boost:false});
  setScreen(e,'chart');
  return e;
}
