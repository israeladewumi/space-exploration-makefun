// Galaxy generation: 72 systems, 8 serpentine sectors, links, kinds, names, sites, relics — one seed, one galaxy.
import { CHART_COLUMNS, MIN_SEPARATION, NAME_COUNT, RELIC_COUNT, SECTOR_COUNT, SECTOR_HEIGHT, SECTOR_WIDTH, SYSTEMS_PER_SECTOR, WORLD_KIND_COUNT } from './config.js';
import { NAME_ENDINGS, generateWorldName, kindTypeIndex, typeWeightForSector, worldKindArtSeed } from './world-kinds.js';

export const SITE_KINDS=[
  {id:'observatory',name:'Observatory',fn:'bank',effect:'Banks, refills, repairs.'},
  {id:'cache',name:'Starlight Cache',fn:'refuel',effect:'+700 starlight.'},
  {id:'garden-anchor',name:'Garden Anchor',fn:'refuel',effect:'+350 starlight.'},
  {id:'derelict-hulk',name:'Derelict Hulk',fn:'gamble',effect:'Salvage gamble.'},
  {id:'pilgrim-shrine',name:'Pilgrim Shrine',fn:'repair',effect:'+30 hull.'},
  {id:'wreck-field',name:'Wreck Field',fn:'gamble',effect:'Risky salvage.'},
  {id:'signal-buoy',name:'Signal Buoy',fn:'info',effect:'Reveals the nearest hidden system.'},
  {id:'comet-rendezvous',name:'Comet Rendezvous',fn:'gamble',effect:'Ride the tail.'},
  {id:'rogue-moon',name:'Rogue Moon',fn:'info',effect:'Reveals sector hazards.'},
  {id:'ancient-gate',name:'Ancient Gate',fn:'info',effect:'Reveals three hidden systems.'},
];
const D2=(a,b)=>{const dx=a.x-b.x,dy=a.y-b.y;return dx*dx+dy*dy;};
export function distanceBetween(a,b){return Math.sqrt(D2(a,b));}
export function siteKindById(siteId){return SITE_KINDS.find(site=>site.id===siteId)||null;}

export function sectorGridPosition(sector){
  const row=Math.floor(sector/CHART_COLUMNS),along=sector%CHART_COLUMNS;
  return{col:row%2===0?along:CHART_COLUMNS-1-along,row};
}
export function sectorRect(sector){
  const{col,row}=sectorGridPosition(sector);
  return{x0:col*SECTOR_WIDTH,y0:row*SECTOR_HEIGHT,x1:(col+1)*SECTOR_WIDTH,y1:(row+1)*SECTOR_HEIGHT};
}
const SECTOR_NUMERALS=['I','II','III','IV','V','VI','VII','VIII'];
const SECTOR_EPITHETS=['Home Reach','Low Verge','Lantern Deep','Far Meridian','Ember Crossing','Stillwater','High Hollow','Last Light'];
export function sectorName(sector){return'Sector '+SECTOR_NUMERALS[sector]+' · '+SECTOR_EPITHETS[sector];}

function placeSystemsInSector(sector,random){
  const rect=sectorRect(sector),cellW=(SECTOR_WIDTH-340)/3,cellH=(SECTOR_HEIGHT-300)/3,placed=[],minSq=MIN_SEPARATION*MIN_SEPARATION;
  for(let slot=0;slot<SYSTEMS_PER_SECTOR;slot++){
    const baseX=rect.x0+170+(slot%3)*cellW+cellW/2,baseY=rect.y0+150+Math.floor(slot/3)*cellH+cellH/2;
    let chosen={x:baseX,y:baseY};
    for(let attempt=0;attempt<40;attempt++){
      const cand={x:baseX+random.range(-72,72),y:baseY+random.range(-62,62)};
      if(placed.every(other=>D2(other,cand)>=minSq)){chosen=cand;break;}
    }
    placed.push(chosen);
  }
  return placed;
}
function reachableFrom(systems,startId){
  const reached=new Set([startId]),queue=[startId];
  while(queue.length>0)for(const nextId of systems[queue.pop()].links)if(!reached.has(nextId)){reached.add(nextId);queue.push(nextId);}
  return reached;
}
function linkNeighbours(systems){
  for(const sys of systems){
    sys.links=systems.filter(other=>other.id!==sys.id)
      .map(other=>({id:other.id,dist:distanceBetween(sys,other)}))
      .sort((a,b)=>a.dist-b.dist||a.id-b.id).slice(0,3).map(entry=>entry.id);
  }
  for(const sys of systems)for(const nbId of sys.links.slice()){const nb=systems[nbId];if(!nb.links.includes(sys.id))nb.links.push(sys.id);}
  for(let guard=0;reachableFrom(systems,0).size<systems.length&&guard<40;guard++){
    const reached=reachableFrom(systems,0);
    let best=null;
    for(const inside of systems){
      if(!reached.has(inside.id))continue;
      for(const outside of systems){if(reached.has(outside.id))continue;const dist=distanceBetween(inside,outside);if(!best||dist<best.dist)best={a:inside.id,b:outside.id,dist};}
    }
    if(!best)break;
    systems[best.a].links.push(best.b);systems[best.b].links.push(best.a);
  }
  for(const sys of systems)sys.links=Array.from(new Set(sys.links)).sort((a,b)=>a-b);
}
function weightedPick(items,random){
  let total=0;
  for(const item of items)total+=item.weight;
  let roll=random.next()*total;
  for(let i=0;i<items.length;i++){roll-=items[i].weight;if(roll<=0)return i;}
  return items.length-1;
}
function assignKinds(systems,random){
  const usedKinds=new Set();
  for(const sys of systems){
    const cands=[];
    for(let kindId=0;kindId<WORLD_KIND_COUNT;kindId++)cands.push({kindId,weight:typeWeightForSector(kindTypeIndex(kindId),sys.sector)*(usedKinds.has(kindId)?1:3.2)});
    sys.kindId=cands[weightedPick(cands,random)].kindId;
    usedKinds.add(sys.kindId);
  }
  // Coverage repair: the chart must show at least 55 of the 60 kinds.
  const counts=new Map();
  for(const sys of systems)counts.set(sys.kindId,(counts.get(sys.kindId)||0)+1);
  const unused=[];
  for(let kindId=0;kindId<WORLD_KIND_COUNT;kindId++)if(!usedKinds.has(kindId))unused.push(kindId);
  for(const donor of systems){
    if(usedKinds.size>=55||unused.length===0)break;
    if(counts.get(donor.kindId)<=2)continue;
    counts.set(donor.kindId,counts.get(donor.kindId)-1);
    donor.kindId=unused.pop();usedKinds.add(donor.kindId);
  }
}
function assignNames(systems,random){
  const shuffled=random.shuffle(Array.from({length:NAME_COUNT},(_,combo)=>combo));
  systems.forEach((sys,index)=>{const combo=shuffled[index];sys.name=generateWorldName(Math.floor(combo/NAME_ENDINGS.length),combo%NAME_ENDINGS.length);});
}
function assignSites(systems,random){
  const claimSite=(sector,siteId)=>{
    const free=systems.filter(sys=>sys.sector===sector&&!sys.siteId);
    if(free.length===0)return null;
    const target=free[random.int(0,free.length-1)];
    target.siteId=siteId;return target;
  };
  const extras=['derelict-hulk','pilgrim-shrine','wreck-field','signal-buoy','comet-rendezvous','rogue-moon','ancient-gate'];
  for(let sector=0;sector<SECTOR_COUNT;sector++){
    if(sector%2===0)claimSite(sector,'observatory');
    claimSite(sector,'cache');
    if(random.next()<0.55)claimSite(sector,'cache');
    claimSite(sector,'garden-anchor');
    const extraCount=random.int(2,3);
    for(let i=0;i<extraCount;i++)claimSite(sector,extras[random.int(0,extras.length-1)]);
  }
  const centre={x:SECTOR_WIDTH/2,y:SECTOR_HEIGHT/2};
  const home=systems.filter(sys=>sys.sector===0).sort((a,b)=>distanceBetween(a,centre)-distanceBetween(b,centre))[0];
  home.siteId='observatory';
  return home;
}
function assignRelics(systems,random){
  const pool=systems.map(sys=>({sys,weight:1+sys.sector*0.85+random.next()*0.6})),chosen=[];
  while(chosen.length<RELIC_COUNT&&pool.length>0)chosen.push(pool.splice(weightedPick(pool,random),1)[0].sys);
  const shuffledRelics=random.shuffle(Array.from({length:RELIC_COUNT},(_,relicId)=>relicId));
  chosen.forEach((sys,index)=>{sys.relicId=shuffledRelics[index];});
}
export function generateStarChart(seed,random){
  const systems=[];
  for(let sector=0;sector<SECTOR_COUNT;sector++){
    placeSystemsInSector(sector,random.fork('sector-'+sector)).forEach((position,slot)=>{
      const id=sector*SYSTEMS_PER_SECTOR+slot;
      systems.push({id,sector,x:position.x,y:position.y,name:'',kindId:0,siteId:null,siteUsed:false,relicId:null,relicTaken:false,revealed:false,charted:false,links:[],artSeed:worldKindArtSeed(0,id)});
    });
  }
  assignNames(systems,random.fork('names'));
  assignKinds(systems,random.fork('kinds'));
  for(const sys of systems)sys.artSeed=worldKindArtSeed(sys.kindId,sys.id);
  linkNeighbours(systems);
  const home=assignSites(systems,random.fork('sites'));
  assignRelics(systems,random.fork('relics'));home.revealed=true;
  return{seed,systems,homeSystemId:home.id,sectors:Array.from({length:SECTOR_COUNT},(_,index)=>({index,rect:sectorRect(index),name:sectorName(index)}))};
}
export function sectorOfPoint(x,y){
  const col=Math.max(0,Math.min(CHART_COLUMNS-1,Math.floor(x/SECTOR_WIDTH))),row=Math.max(0,Math.min(1,Math.floor(y/SECTOR_HEIGHT)));
  return row*CHART_COLUMNS+(row%2===0?col:CHART_COLUMNS-1-col);
}
export function chartedInSector(chart,sector){return chart.systems.filter(sys=>sys.sector===sector&&sys.charted).length;}
export function nearestSystem(chart,x,y,filter){
  let best=null,bestDist=Infinity;
  for(const sys of chart.systems){
    if(filter&&!filter(sys))continue;
    const dist=Math.hypot(sys.x-x,sys.y-y);
    if(dist<bestDist){best=sys;bestDist=dist;}
  }
  return best;
}
