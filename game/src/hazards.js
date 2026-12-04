// Hazards: nine kinds seeded deep; the banner names the nearest zone and its live distance.
import { HAZARD_COUNT, SECTOR_COUNT, WARNING_RANGE } from './config.js';
import { sectorRect } from './star-chart.js';

export const HAZARD_KINDS=[
  {id:'solar-flare',name:'Solar Flare',effect:'hull',hullRate:6,colour:'#c2521d',rule:'Burns hull 6/s inside.'},
  {id:'debris-shoal',name:'Debris Shoal',effect:'hull-push',hullRate:4,colour:'#6e6257',rule:'4 hull/s plus a shove.'},
  {id:'gravity-reef',name:'Gravity Reef',effect:'pull',hullRate:0,colour:'#4a5d8a',rule:'Drags ship to centre.'},
  {id:'ion-storm',name:'Ion Storm',effect:'drain',hullRate:3,drain:18,colour:'#5a5f8a',rule:'Drains 18 starlight, 3 hull /s.'},
  {id:'comet-swarm',name:'Comet Swarm',effect:'hull',hullRate:5,colour:'#3f7d8c',rule:'Batters hull 5/s.'},
  {id:'dark-nebula',name:'Dark Nebula',effect:'blind',hullRate:0,colour:'#3a3548',rule:'Scans fail inside; fly closer.'},
  {id:'pirate-beacon',name:'Pirate Beacon',effect:'lure',hullRate:0,colour:'#a33b3b',rule:'False cache: −150 starlight.'},
  {id:'hull-leeches',name:'Hull Leeches',effect:'hull-drag',hullRate:3,colour:'#5d7a3a',rule:'3 hull/s and drag.'},
  {id:'the-stillness',name:'The Stillness',effect:'still',hullRate:0,colour:'#7a7f8c',rule:'Drift dies here.'},
];
const distTo=(x,y,p)=>Math.hypot(p.x-x,p.y-y);
export function hazardKindById(hazardKindId){return HAZARD_KINDS.find(kind=>kind.id===hazardKindId)||null;}
const damagingKind=kindId=>{const kind=hazardKindById(kindId);return kind&&kind.hullRate>0;};

export function placeHazardZones(chart,random){
  const zones=[],zoneCount=11,home=chart.systems[chart.homeSystemId];
  const keepsSafeRing=(sys,cand)=>{
    let safePoints=0;
    for(let i=0;i<16;i++){
      const angle=(i/16)*Math.PI*2,x=sys.x+Math.cos(angle)*78,y=sys.y+Math.sin(angle)*78;
      if(distTo(x,y,cand)<cand.radius+10)continue;
      if(!zones.some(zone=>damagingKind(zone.kindId)&&distTo(x,y,zone)<zone.radius+10))safePoints++;
    }
    return safePoints>=4;
  };
  const isFair=(x,y,radius,kindId)=>{
    if(distTo(x,y,home)<radius+220)return false;
    for(const sys of chart.systems)if(distTo(x,y,sys)<radius-70)return false;
    if(damagingKind(kindId))for(const sys of chart.systems){if(distTo(x,y,sys)<=radius+220&&!keepsSafeRing(sys,{x,y,radius}))return false;}
    return true;
  };
  const findFairSpot=(rect,radius,kindId)=>{
    for(let attempt=0;attempt<40;attempt++){const x=random.range(rect.x0+190,rect.x1-190),y=random.range(rect.y0+170,rect.y1-170);if(isFair(x,y,radius,kindId))return{x,y,radius};}
    for(let attempt=0;attempt<80;attempt++){const shrunk=Math.max(135,radius-attempt*2),x=random.range(140,4260),y=random.range(140,1660);if(isFair(x,y,shrunk,kindId))return{x,y,radius:shrunk};}
    let best=null,bestClear=-Infinity;
    for(let gx=200;gx<=4200;gx+=200)for(let gy=200;gy<=1600;gy+=200){
      let clearance=distTo(gx,gy,home)-220;
      for(const sys of chart.systems)clearance=Math.min(clearance,distTo(gx,gy,sys)+70);
      if(clearance>bestClear){bestClear=clearance;best={x:gx,y:gy,radius:Math.max(120,Math.min(radius,clearance))};}
    }
    return best;
  };
  const pushZone=(id,kindId,sector,spot)=>zones.push({id,kindId,sector,x:spot.x,y:spot.y,radius:spot.radius,revealed:false,weathered:false,sprung:false});
  for(let i=0;i<zoneCount;i++){
    const sector=Math.min(SECTOR_COUNT-1,Math.floor(Math.pow(random.next(),0.62)*SECTOR_COUNT));
    const kind=HAZARD_KINDS[random.int(0,HAZARD_COUNT-1)];
    pushZone(i,kind.id,sector,findFairSpot(sectorRect(sector),random.range(170,265),kind.id));
  }
  pushZone(zoneCount,'ion-storm',5,findFairSpot(sectorRect(5),290,'ion-storm'));
  return zones;
}
export function zoneDistance(zone,x,y){return Math.max(0,Math.hypot(zone.x-x,zone.y-y)-zone.radius);}
export function shipInsideZone(zone,x,y){return Math.hypot(zone.x-x,zone.y-y)<=zone.radius;}
export function hazardWarningFor(e){
  let nearest=null,nd=Infinity;
  for(const zone of e.hazards){const dist=zoneDistance(zone,e.ship.x,e.ship.y);if(dist<nd){nd=dist;nearest=zone;}}
  if(!nearest||nd>WARNING_RANGE)return null;
  const kind=hazardKindById(nearest.kindId),inside=shipInsideZone(nearest,e.ship.x,e.ship.y);
  return{zone:nearest,kind,distance:Math.round(nd),inside,risk:inside?3:nd<320?2:1};
}
export function applyHazardEffect(e,zone,dt){
  const kind=hazardKindById(zone.kindId),ship=e.ship,events={hullDamage:0,drain:0,damaged:false};
  if(!kind||!shipInsideZone(zone,ship.x,ship.y))return events;
  zone.revealed=true;
  if(kind.hullRate>0){
    const damage=kind.hullRate*e.bonuses.hullDamageFactor*dt;
    ship.hull=Math.max(0,ship.hull-damage);events.hullDamage+=damage;events.damaged=true;
  }
  if(kind.effect==='drain'){const drain=Math.min(ship.starlight,kind.drain*dt);ship.starlight-=drain;events.drain+=drain;}
  else if(kind.effect==='hull-push'){const angle=Math.atan2(ship.y-zone.y,ship.x-zone.x)+Math.PI/2;ship.vx+=Math.cos(angle)*26*dt;ship.vy+=Math.sin(angle)*26*dt;}
  else if(kind.effect==='pull'){const dx=zone.x-ship.x,dy=zone.y-ship.y,dist=Math.max(40,Math.hypot(dx,dy));ship.vx+=(dx/dist)*34*dt;ship.vy+=(dy/dist)*34*dt;}
  else if(kind.effect==='hull-drag'){const drag=Math.max(0,1-dt*0.85);ship.vx*=drag;ship.vy*=drag;}
  else if(kind.effect==='still'){const still=Math.max(0,1-dt*1.9);ship.vx*=still;ship.vy*=still;}
  else if(kind.effect==='lure'&&!zone.sprung&&Math.hypot(zone.x-ship.x,zone.y-ship.y)<zone.radius*0.55){
    zone.sprung=true;
    const taken=Math.min(ship.starlight,150);
    ship.starlight-=taken;events.drain+=taken;events.sprung=true;
  }
  return events;
}
export function updateHazards(e,dt){
  const totals={hullDamage:0,drain:0,damaged:false,weatheredNow:[],sprung:false};
  for(const zone of e.hazards){
    const inside=shipInsideZone(zone,e.ship.x,e.ship.y),events=applyHazardEffect(e,zone,dt);
    totals.hullDamage+=events.hullDamage;totals.drain+=events.drain;
    if(events.damaged)totals.damaged=true;
    if(events.sprung)totals.sprung=true;
    if(inside)zone.entered=true;
    if(!inside&&zone.entered&&!zone.weathered){zone.weathered=true;zone.entered=false;totals.weatheredNow.push(zone);}
  }
  return totals;
}
export function blindZonesOf(e){return e.hazards.filter(zone=>zone.kindId==='dark-nebula');}
export function revealHazardsInSector(e,sector){
  let revealed=0;
  for(const zone of e.hazards)if(zone.sector===sector&&!zone.revealed){zone.revealed=true;revealed++;}
  return revealed;
}
