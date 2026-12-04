// Relics: 48 pieces, 6 sets of 8; completing a set bolts a named bonus onto the ship.
import { RELIC_SET_COUNT, SET_SIZE } from './config.js';

export const RELIC_SETS=[
  {name:'Meridian Rings',bonus:'Thrifty Pulse',detail:'scans cost 60',pieces:['Ring of First Light','Ring of Low Gate','Ring of Quiet Hours','Ring of the Surveyor','Ring of Returning','Ring of Deep Watch','Ring of Embers','Ring of the Meridian']},
  {name:'Chart Leaves',bonus:'Wide Ring',detail:'scan radius 680 px',pieces:['Leaf of Home Reach','Leaf of Soundings','Leaf of Lantern Deep','Leaf of Crossings','Leaf of Stillwater','Leaf of High Hollow','Leaf of Far Verge','Leaf of Last Light']},
  {name:'Keel Plates',bonus:'Brass Plating',detail:'hull damage at 60%',pieces:['Plate of the Bow','Plate of the Keel','Plate of the Stern','Plate of the Vanes','Plate of the Sphere','Plate of the Ring','Plate of the Lantern','Plate of the Heart']},
  {name:'Survey Lenses',bonus:'Quick Glass',detail:'surveys at 65% time',pieces:['Lens of Dawn','Lens of the Verge','Lens of Deep Water','Lens of the Ember','Lens of the Hollow','Lens of the Crown','Lens of the Watch','Lens of the Zenith']},
  {name:'Vane Feathers',bonus:'Light Vanes',detail:'thrust burns 25% less',pieces:['Feather of Trade Wind','Feather of Crossing','Feather of Long Drift','Feather of Slipstream','Feather of the Gale','Feather of the Calm','Feather of the Ascent','Feather of Homeward']},
  {name:'Reserve Bells',bonus:'Early Bell',detail:'reserve at 450',pieces:['Bell of First Watch','Bell of the Stores','Bell of Crossing','Bell of the Deep','Bell of the Return','Bell of the Lantern','Bell of the Meridian','Bell of Last Light']},
];
export function relicById(relicId){
  const setId=Math.floor(relicId/SET_SIZE),piece=relicId%SET_SIZE,set=RELIC_SETS[setId];
  return{relicId,setId,setName:set.name,label:set.pieces[piece],bonus:set.bonus,detail:set.detail};
}
export function ownedInSet(owned,setId){
  let count=0;
  for(const relicId of owned)if(Math.floor(relicId/SET_SIZE)===setId)count++;
  return count;
}
export function completedSets(owned){
  const done=[];
  for(let setId=0;setId<RELIC_SET_COUNT;setId++)if(ownedInSet(owned,setId)===SET_SIZE)done.push(setId);
  return done;
}
export function setProgressText(owned,setId){return ownedInSet(owned,setId)+'/'+SET_SIZE;}
export function nextUpgradeFor(owned){
  let best=null;
  for(let setId=0;setId<RELIC_SET_COUNT;setId++){
    const have=ownedInSet(owned,setId);
    if(have>=SET_SIZE)continue;
    const set=RELIC_SETS[setId];
    const cand={setId,setName:set.name,owned:have,needed:SET_SIZE-have,bonus:set.bonus,detail:set.detail};
    if(!best||cand.needed<best.needed)best=cand;
  }
  if(!best)return{setId:-1,setName:'Grand Orrery',owned:SET_SIZE,needed:0,bonus:'Grand Orrery',detail:'every set complete'};
  return best;
}
