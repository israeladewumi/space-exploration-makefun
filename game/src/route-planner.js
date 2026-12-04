// Route planning: clicks plot courses priced from the real burn profile; refuel-bent vs direct.
import { ROUTE_FIXED_COST, ROUTE_PER_PX, ROUTE_SCANS, STARLIGHT_CAP } from './config.js';
import { scanStarlightCost } from './scan-pulse.js';
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function routeStarlightCost(distancePx,scans,scanCost){
  return Math.round(ROUTE_FIXED_COST+distancePx*ROUTE_PER_PX+scans*(scanCost===undefined?90:scanCost));
}
export function plotCourse(e,x,y){
  const distance=Math.hypot(x-e.ship.x,y-e.ship.y);
  let target=null,targetDist=130;
  for(const sys of e.chart.systems){const dist=Math.hypot(sys.x-x,sys.y-y);if(dist<targetDist){targetDist=dist;target=sys;}}
  e.course={x:target?target.x:x,y:target?target.y:y,systemId:target?target.id:null,distance:Math.round(distance),cost:routeStarlightCost(distance,ROUTE_SCANS,scanStarlightCost(e))};
  e.counters.routes++;
  return e.course;
}
export function reserveWarning(e,route){
  const arrival=route.arrival,threshold=e.bonuses.reserveThreshold;
  return arrival>=threshold?null:{arrival,threshold,text:'arrives with '+arrival+' — below reserve'};
}
function routeHazards(e,points){
  const found=[];
  for(let i=0;i<points.length-1;i++){
    const from=points[i],to=points[i+1],dx=to.x-from.x,dy=to.y-from.y,lengthSq=dx*dx+dy*dy;
    if(lengthSq===0)continue;
    for(const zone of e.hazards){
      const t=Math.max(0,Math.min(1,((zone.x-from.x)*dx+(zone.y-from.y)*dy)/lengthSq));
      if(Math.hypot(zone.x-(from.x+dx*t),zone.y-(from.y+dy*t))<zone.radius+60&&!found.includes(zone.kindId))found.push(zone.kindId);
    }
  }
  return found;
}
function buildRoute(e,points,ri){
  const scanCost=scanStarlightCost(e),legs=[],dists=[];
  let totalDist=0;
  for(let i=0;i<points.length-1;i++){
    const distance=D(points[i+1],points[i]);
    totalDist+=distance;dists.push(Math.round(distance));
    legs.push({cost:Math.round(distance*ROUTE_PER_PX)+(i===0?ROUTE_FIXED_COST:0)});
  }
  const scans=Math.max(1,Math.round(totalDist/1600)),hazards=routeHazards(e,points);
  const cost=Math.round(routeStarlightCost(totalDist,scans,scanCost)*(1+hazards.length*0.08));
  let arrival=e.ship.starlight-cost,caches=0;
  if(ri){
    let before=0;
    for(let i=0;i<ri;i++)before+=dists[i];
    const spent=ROUTE_FIXED_COST+before*ROUTE_PER_PX+Math.round(before/1600)*scanCost;
    const gain=e.chart.systems[points[ri].systemId].siteId==='observatory'?STARLIGHT_CAP:700;
    arrival=Math.min(STARLIGHT_CAP,e.ship.starlight-spent+gain)-(cost-spent);
    caches=1;
  }
  const route={points,legs,scans,cost,caches,hazards,arrival:Math.round(arrival)};
  route.warning=reserveWarning(e,route);
  return route;
}
export function compareRoutes(e,targetId){
  const target=e.chart.systems[targetId];
  if(!target)return null;
  const start={x:e.ship.x,y:e.ship.y,systemId:null},goal={x:target.x,y:target.y,systemId:target.id};
  if(D(goal,start)<60)return null;
  const direct=buildRoute(e,[start,goal],null);
  let refuel=null,refuelDist=Infinity;
  for(const sys of e.chart.systems){
    if(sys.siteId!=='cache'&&sys.siteId!=='observatory'&&sys.siteId!=='garden-anchor')continue;
    if(sys.id===targetId||(sys.siteUsed&&sys.siteId!=='observatory'))continue;
    const dist=D(sys,start)+D(target,sys);
    if(dist<refuelDist){refuelDist=dist;refuel=sys;}
  }
  const viaRefuel=refuel?buildRoute(e,[start,{x:refuel.x,y:refuel.y,systemId:refuel.id},goal],1):direct;
  return{routeA:viaRefuel,routeB:direct,targetSystemId:targetId};
}
