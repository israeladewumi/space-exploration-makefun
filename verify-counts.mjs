// BRASS ORRERY count verification: every title number proven against the live game modules.
// Run from the repo root: node verify-counts.mjs — exits nonzero if any assertion fails.
import { GAME_TITLE, HAZARD_COUNT, MAX_DISCOVERY_VALUE, MEDAL_CATEGORY_COUNT, MEDAL_COUNT, MEDAL_TIER_COUNT, NAME_COUNT, NAME_ENDING_COUNT, NAME_STEM_COUNT, RANK_COUNT, RELIC_COUNT, RELIC_SET_COUNT, SET_SIZE, SITE_KIND_COUNT, STAR_SYSTEM_COUNT, SYSTEMS_PER_SECTOR, WORLD_KIND_COUNT } from './game/src/config.js';
import { NAME_ENDINGS, NAME_STEMS, SURFACE_VARIANTS, WORLD_TYPES, describeWorldKind } from './game/src/world-kinds.js';
import { SITE_KINDS, generateStarChart } from './game/src/star-chart.js';
import { HAZARD_KINDS, hazardKindById, placeHazardZones, shipInsideZone } from './game/src/hazards.js';
import { RELIC_SETS } from './game/src/relics.js';
import { MEDAL_CATEGORIES, RANKS, awardMedals } from './game/src/medals.js';
import { discoveryValue } from './game/src/score.js';
import { createSeededRandom } from './game/src/rng.js';

let failures=0;
function check(name,condition,detail){
  console.log((condition?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
  if(!condition)failures++;
}

// Rebuild the staged galaxy exactly as startExpedition does.
const seed=6,random=createSeededRandom(seed);
const chart=generateStarChart(seed,random.fork('galaxy'));
const zones=placeHazardZones(chart,random.fork('hazards'));
const systems=chart.systems,home=systems[chart.homeSystemId];

// 72 star systems, BFS-connected over neighbour links.
check('72 systems',systems.length===72&&STAR_SYSTEM_COUNT===72,systems.length+' placed');
check('8 sectors x 9',chart.sectors.length===8&&systems.every(sys=>sys.sector>=0&&sys.sector<8));
{
  const reached=new Set([0]),queue=[0];
  while(queue.length>0)for(const nextId of systems[queue.pop()].links)if(!reached.has(nextId)){reached.add(nextId);queue.push(nextId);}
  check('chart BFS-connected',reached.size===72,reached.size+'/72 reached');
  check('every system linked',systems.every(sys=>sys.links.length>=1));
}

// 60 world kinds: 12 types x 5 variants, 60 distinct labels, seed-6 coverage >=55.
check('60 kinds definable',WORLD_TYPES.length===12&&SURFACE_VARIANTS.length===5&&WORLD_KIND_COUNT===60);
{
  const labels=new Set();
  for(let kindId=0;kindId<60;kindId++)labels.add(describeWorldKind(kindId).label);
  check('60 distinct kind labels',labels.size===60,labels.size+'/60');
  const met=new Set(systems.map(sys=>sys.kindId));
  check('seed-6 kind coverage >=55',met.size>=55,met.size+'/60 met');
}

// 576 names: 24 stems x 24 endings, all combinations distinct, 72 distinct on the chart.
check('576 name combos',NAME_STEMS.length===24&&NAME_ENDINGS.length===24&&NAME_COUNT===576&&NAME_STEM_COUNT*NAME_ENDING_COUNT===576);
check('name parts all distinct',new Set(NAME_STEMS).size===24&&new Set(NAME_ENDINGS).size===24);
check('72 distinct chart names',new Set(systems.map(sys=>sys.name)).size===72);

// 48 relics: 6 sets of 8, all placed, at most one per system, each set completable.
check('48 relic pieces authored',RELIC_SETS.length===6&&RELIC_SETS.every(set=>set.pieces.length===8)&&RELIC_SET_COUNT*SET_SIZE===48&&RELIC_COUNT===48);
{
  const placed=systems.filter(sys=>sys.relicId!==null);
  check('48 relics placed',placed.length===48,placed.length+' placed');
  check('relic ids distinct 0..47',new Set(placed.map(sys=>sys.relicId)).size===48&&placed.every(sys=>sys.relicId>=0&&sys.relicId<48));
  check('each set completable',[0,1,2,3,4,5].every(setId=>placed.filter(sys=>Math.floor(sys.relicId/8)===setId).length===8));
}

// 10 site kinds with observatory/cache guarantees and non-empty effect rules.
check('10 site kinds',SITE_KINDS.length===10&&SITE_KIND_COUNT===10);
check('site effects non-empty',SITE_KINDS.every(site=>site.effect&&site.effect.length>0&&site.fn));
check('home is an observatory',home.siteId==='observatory',home.name);
check('observatory in every even sector',[0,2,4,6].every(sector=>systems.some(sys=>sys.sector===sector&&sys.siteId==='observatory')));
check('cache in every sector',[0,1,2,3,4,5,6,7].every(sector=>systems.some(sys=>sys.sector===sector&&sys.siteId==='cache')));
check('systems per sector',SYSTEMS_PER_SECTOR===9&&[0,1,2,3,4,5,6,7].every(sector=>systems.filter(sys=>sys.sector===sector).length===9));

// 9 hazard kinds, 12 zones, placement fairness.
check('9 hazard kinds',HAZARD_KINDS.length===9&&HAZARD_COUNT===9);
check('hazard rules non-empty',HAZARD_KINDS.every(kind=>kind.rule&&kind.rule.length>0&&kind.effect));
check('12 hazard zones',zones.length===12,zones.length+' placed');
check('sector-5 ion storm placed',zones.some(zone=>zone.kindId==='ion-storm'&&zone.sector===5));
check('zones biased to deeper sectors',zones.filter(zone=>zone.sector>=4).length>=6,zones.filter(zone=>zone.sector>=4).length+'/12 deep');
{
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  check('no system within radius-70 of a zone centre',zones.every(zone=>systems.every(sys=>dist(sys,zone)>=zone.radius-70)));
  check('home clears every zone by radius+220',zones.every(zone=>dist(home,zone)>=zone.radius+220));
  const damaging=zones.filter(zone=>hazardKindById(zone.kindId).hullRate>0);
  const ringSafe=sys=>{
    let safe=0;
    for(let i=0;i<16;i++){
      const angle=(i/16)*Math.PI*2,x=sys.x+Math.cos(angle)*78,y=sys.y+Math.sin(angle)*78;
      if(!damaging.some(zone=>Math.hypot(x-zone.x,y-zone.y)<zone.radius+10))safe++;
    }
    return safe>=4;
  };
  check('damaging zones leave a safe survey ring',damaging.every(zone=>systems.filter(sys=>dist(sys,zone)<=zone.radius+220).every(ringSafe)));
  check('shipInsideZone agrees with radius',zones.every(zone=>shipInsideZone(zone,zone.x,zone.y)&&!shipInsideZone(zone,zone.x+zone.radius+1,zone.y)));
}

// 96 medals: 16 categories x 6 strictly increasing tiers, count derived from counters.
check('16 medal categories',MEDAL_CATEGORIES.length===16&&MEDAL_CATEGORY_COUNT===16&&MEDAL_TIER_COUNT===6&&MEDAL_COUNT===96);
check('medal tiers strictly increasing',MEDAL_CATEGORIES.every(cat=>cat.marks.length===6&&cat.marks.every((mark,i)=>i===0||mark>cat.marks[i-1])));
check('medal counter keys bound',MEDAL_CATEGORIES.every(cat=>typeof cat.key==='string'&&cat.key.length>0),MEDAL_CATEGORIES.map(cat=>cat.key).join(','));
{
  const zero={charted:0,relics:0,scans:0,weathered:0,closeCalls:0,bankedPts:0,sets:0,deepSector:0,surveys:0,caches:0,repairs:0,routes:0,finds:0,banks:0,drift:0,expeditions:0};
  const full={charted:72,relics:48,scans:60,weathered:12,closeCalls:8,bankedPts:10000000,sets:6,deepSector:8,surveys:72,caches:14,repairs:10,routes:48,finds:96,banks:14,drift:48000,expeditions:12};
  check('medals derived: 0 at zero counters',awardMedals(zero).count===0);
  check('medals derived: 96 at full counters',awardMedals(full).count===96,awardMedals(full).count+'/96');
  // Harness: each category awards its first tier when its counter reaches tier 1.
  const harnessOk=MEDAL_CATEGORIES.every(cat=>{
    const counters={...zero};counters[cat.key]=cat.marks[0];
    return awardMedals(counters).count>=1;
  });
  check('each medal category can award tier 1',harnessOk);
}

// 8 ranks with increasing thresholds.
check('8 ranks',RANKS.length===8&&RANK_COUNT===8);
check('rank thresholds increasing from 0',RANKS[0].need===0&&RANKS.every((rank,i)=>i===0||rank.need>RANKS[i-1].need),RANKS.map(rank=>rank.name).join(' < '));

// Score ceiling: max VALUE is 62,000 before DEPTH and RISK.
{
  const maxValue=discoveryValue({system:systems.find(sys=>sys.kindId===59)||{kindId:59,sector:7},relicId:0,setCompleted:true,firstInSector:true,bonusValue:0});
  check('max VALUE 62000',maxValue===62000&&MAX_DISCOVERY_VALUE===62000,maxValue+'');
  const plainValue=discoveryValue({system:{kindId:0,sector:0},relicId:null,setCompleted:false,firstInSector:false,bonusValue:0});
  check('plain VALUE 600',plainValue===600,plainValue+'');
}

// The locked title: 156 chars, six numbers matching the constants.
check('title is 156 chars',GAME_TITLE.length===156,GAME_TITLE.length+' chars');
check('title numbers match constants',
  GAME_TITLE.includes(STAR_SYSTEM_COUNT+' star systems')&&GAME_TITLE.includes(WORLD_KIND_COUNT+' world kinds')&&
  GAME_TITLE.includes(RELIC_COUNT+' relics')&&GAME_TITLE.includes(HAZARD_COUNT+' hazards')&&
  GAME_TITLE.includes(MEDAL_COUNT+' medals')&&GAME_TITLE.includes(RANK_COUNT+' ranks'));

console.log(failures===0?'VERIFY-COUNTS: ALL PASS':'VERIFY-COUNTS: '+failures+' FAILURE(S)');
process.exit(failures===0?0:1);
