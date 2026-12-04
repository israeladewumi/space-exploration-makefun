// Medals and ranks: 96 medals (16 x 6 formula tiers over live counters), 8 expedition ranks.
import { MEDAL_TIER_COUNT } from './config.js';

function medalThresholdsFor(base,full){
  const marks=[];
  for(let tier=0;tier<MEDAL_TIER_COUNT;tier++)marks.push(Math.max((marks[marks.length-1]||0)+1,Math.round(base*Math.pow(full/base,tier/(MEDAL_TIER_COUNT-1)))));
  return marks;
}
function category(id,key,name,base,full){return{id,key,name,base,full,marks:medalThresholdsFor(base,full)};}
export const MEDAL_CATEGORIES=[
  category(0,'charted','Chartmaker',1,72),category(1,'relics','Relic Keeper',1,48),
  category(2,'scans','Pulse Caster',1,60),category(3,'weathered','Storm Rider',1,12),
  category(4,'closeCalls','Close Shave',1,8),category(5,'bankedPts','Vault Keeper',1000,10000000),
  category(6,'sets','Set Finisher',1,6),category(7,'deepSector','Deep Goer',1,8),
  category(8,'surveys','Surveyor',1,72),category(9,'caches','Cache Finder',1,14),
  category(10,'repairs','Hull Tender',1,10),category(11,'routes','Course Plotter',1,48),
  category(12,'finds','Log Keeper',1,96),category(13,'banks','Bank Runner',1,14),
  category(14,'drift','Long Drifter',1000,48000),category(15,'expeditions','Expeditioner',1,12),
];
export function tiersEarnedIn(cat,value){return cat.marks.filter(mark=>value>=mark).length;}
export function awardMedals(counters){
  let count=0;
  for(const cat of MEDAL_CATEGORIES)count+=tiersEarnedIn(cat,counters[cat.key]||0);
  return{count};
}
export const RANKS=[
  {name:'Ink Apprentice',need:0},{name:'Chart Reader',need:4000},
  {name:'Surveyor',need:10000},{name:'Pathfinder',need:22000},
  {name:'Star Captain',need:45000},{name:'Ring Keeper',need:90000},
  {name:'Grand Cartographer',need:150000},{name:'Meridian Keeper',need:176500},
];
export function expeditionRankFor(e){
  const composite=Math.round(e.counters.charted*1000+e.counters.relics*2000+e.banked/1000);
  let index=0;
  for(let i=0;i<RANKS.length;i++)if(composite>=RANKS[i].need)index=i;
  const next=index+1<RANKS.length?RANKS[index+1]:null;
  return{index,name:RANKS[index].name,nextThreshold:next?next.need:null,nextName:next?next.name:null};
}
