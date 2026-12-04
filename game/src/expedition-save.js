// Persistence: meta progress and resumable expeditions; shot/autopilot modes never read saves.
const EXPEDITION_KEY='brass-orrery-expedition',META_KEY='brass-orrery-meta';
function storage(){try{return typeof localStorage==='undefined'?null:localStorage;}catch{return null;}}
function readJson(key){
  const store=storage();
  if(!store)return null;
  try{const raw=store.getItem(key);return raw?JSON.parse(raw):null;}catch{return null;}
}
function writeJson(key,data){
  const store=storage();
  if(!store)return false;
  try{store.setItem(key,JSON.stringify(data));return true;}catch{return false;}
}
export function saveExpedition(e){
  return writeJson(EXPEDITION_KEY,{
    seed:e.seed,sol:e.sol,scansTotal:e.scansTotal,banked:e.banked,unbanked:e.unbanked,
    ship:{x:e.ship.x,y:e.ship.y,starlight:e.ship.starlight,hull:e.ship.hull},
    counters:e.counters,owned:Array.from(e.owned),log:e.log.slice(-12),
    systems:e.chart.systems.map(sys=>({revealed:sys.revealed,charted:sys.charted,siteUsed:sys.siteUsed,relicTaken:sys.relicTaken})),
    hazards:e.hazards.map(zone=>({revealed:zone.revealed,weathered:zone.weathered,sprung:zone.sprung})),
  });
}
export function loadExpedition(){return readJson(EXPEDITION_KEY);}
export function clearExpedition(){
  const store=storage();
  if(!store)return;
  try{store.removeItem(EXPEDITION_KEY);}catch{/* resume point only */}
}
export function defaultMetaProgress(){return{bestScore:0,expeditions:0,met:[],bestMedals:0};}
export function saveMetaProgress(meta){return writeJson(META_KEY,meta);}
export function loadMetaProgress(){
  const parsed=readJson(META_KEY);
  if(!parsed)return defaultMetaProgress();
  return{bestScore:parsed.bestScore||0,expeditions:parsed.expeditions||0,met:Array.isArray(parsed.met)?parsed.met:[],bestMedals:parsed.bestMedals||0};
}
