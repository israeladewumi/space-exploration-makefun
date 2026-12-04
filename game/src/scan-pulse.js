// The scan pulse: starlight up front, a brass ring reveals systems as the front passes; nebulae swallow it.
import { SCAN_COOLDOWN, SCAN_RING } from './config.js';

export function scanStarlightCost(e){return e.bonuses.scanCost;}
export function scanRadiusFor(e){return e.bonuses.scanRadius;}
export function pointInsideZones(x,y,zones){
  for(const zone of zones){const dx=x-zone.x,dy=y-zone.y;if(dx*dx+dy*dy<=zone.radius*zone.radius)return zone;}
  return null;
}
export function revealWithinRadius(chart,x,y,radius,blindZones){
  const ids=[],origin=pointInsideZones(x,y,blindZones);
  for(const sys of chart.systems){
    if(Math.hypot(sys.x-x,sys.y-y)>radius)continue;
    const sysZone=pointInsideZones(sys.x,sys.y,blindZones);
    if(sysZone&&origin!==sysZone)continue;
    if(!sys.revealed)ids.push(sys.id);
  }
  return ids;
}
export function castScanPulse(e,blindZones){
  const cost=scanStarlightCost(e);
  if(e.ship.starlight<cost||e.cooldown>0)return{cast:false,cost,ids:[],revealedCount:0};
  e.ship.starlight-=cost;
  const radius=scanRadiusFor(e),ids=revealWithinRadius(e.chart,e.ship.x,e.ship.y,radius,blindZones);
  for(const id of ids)e.chart.systems[id].revealed=true;
  e.scan={active:true,t:0,cx:e.ship.x,cy:e.ship.y,radius,cost,ids,revealedCount:ids.length,pinged:[]};
  e.cooldown=SCAN_COOLDOWN;
  return{cast:true,cost,ids,revealedCount:ids.length,radius};
}
export function scanRingRadiusAt(scan){
  if(!scan||!scan.active)return 0;
  const f=Math.min(1,scan.t/SCAN_RING);
  return scan.radius*(1-Math.pow(1-f,2));
}
export function updateScanPulse(e,dt){
  if(e.cooldown>0)e.cooldown=Math.max(0,e.cooldown-dt);
  if(!e.scan||!e.scan.active)return;
  e.scan.t+=dt;
  const front=scanRingRadiusAt(e.scan);
  for(const id of e.scan.ids){
    if(e.scan.pinged.includes(id))continue;
    const sys=e.chart.systems[id];
    if(Math.hypot(sys.x-e.scan.cx,sys.y-e.scan.cy)<=front)e.scan.pinged.push(id);
  }
  if(e.scan.t>=SCAN_RING+0.9)e.scan.active=false;
}
