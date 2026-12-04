// Relics: 48 pieces in 6 sets of 8, scattered by the chart generator with
// a bias to the deep sectors. Completing a set bolts one named bonus onto
// the ship, so every find bends the next route decision.
import { RELIC_SET_COUNT, RELICS_PER_SET } from './config.js';

export const RELIC_SETS = [
  {
    id: 0,
    name: 'Meridian Rings',
    bonusName: 'Thrifty Pulse',
    bonusText: 'scans cost 60 starlight',
    pieces: ['Ring of First Light', 'Ring of the Low Gate', 'Ring of Quiet Hours', 'Ring of the Surveyor', 'Ring of Returning', 'Ring of the Deep Watch', 'Ring of Embers', 'Ring of the Meridian'],
  },
  {
    id: 1,
    name: 'Chart Leaves',
    bonusName: 'Wide Ring',
    bonusText: 'scan radius 680 px',
    pieces: ['Leaf of the Home Reach', 'Leaf of Soundings', 'Leaf of the Lantern Deep', 'Leaf of Crossings', 'Leaf of the Stillwater', 'Leaf of High Hollow', 'Leaf of the Far Verge', 'Leaf of Last Light'],
  },
  {
    id: 2,
    name: 'Keel Plates',
    bonusName: 'Brass Plating',
    bonusText: 'hazard hull damage cut to 60%',
    pieces: ['Plate of the Bow', 'Plate of the Keel', 'Plate of the Stern', 'Plate of the Vanes', 'Plate of the Sphere', 'Plate of the Ring', 'Plate of the Lantern', 'Plate of the Heart'],
  },
  {
    id: 3,
    name: 'Survey Lenses',
    bonusName: 'Quick Glass',
    bonusText: 'surveys take 65% of the time',
    pieces: ['Lens of Dawn', 'Lens of the Verge', 'Lens of Deep Water', 'Lens of the Ember', 'Lens of the Hollow', 'Lens of the Crown', 'Lens of the Watch', 'Lens of the Zenith'],
  },
  {
    id: 4,
    name: 'Vane Feathers',
    bonusName: 'Light Vanes',
    bonusText: 'thrust burns 25% less starlight',
    pieces: ['Feather of the Trade Wind', 'Feather of the Crossing', 'Feather of the Long Drift', 'Feather of the Slipstream', 'Feather of the Gale', 'Feather of the Calm', 'Feather of the Ascent', 'Feather of the Homeward'],
  },
  {
    id: 5,
    name: 'Reserve Bells',
    bonusName: 'Early Bell',
    bonusText: 'reserve warnings from 450 starlight',
    pieces: ['Bell of the First Watch', 'Bell of the Stores', 'Bell of the Crossing', 'Bell of the Deep', 'Bell of the Return', 'Bell of the Lantern', 'Bell of the Meridian', 'Bell of Last Light'],
  },
];

export function relicById(relicId) {
  const setId = Math.floor(relicId / RELICS_PER_SET);
  const pieceIndex = relicId % RELICS_PER_SET;
  const set = RELIC_SETS[setId];
  return {
    relicId,
    setId,
    pieceIndex,
    setName: set.name,
    label: set.pieces[pieceIndex],
    bonusName: set.bonusName,
    bonusText: set.bonusText,
  };
}

export function ownedInSet(ownedRelics, setId) {
  let count = 0;
  for (const relicId of ownedRelics) {
    if (Math.floor(relicId / RELICS_PER_SET) === setId) count++;
  }
  return count;
}

export function completedSets(ownedRelics) {
  const done = [];
  for (let setId = 0; setId < RELIC_SET_COUNT; setId++) {
    if (ownedInSet(ownedRelics, setId) === RELICS_PER_SET) done.push(setId);
  }
  return done;
}

export function setProgressText(ownedRelics, setId) {
  return ownedInSet(ownedRelics, setId) + '/' + RELICS_PER_SET;
}

export function nextUpgradeFor(ownedRelics) {
  let best = null;
  for (let setId = 0; setId < RELIC_SET_COUNT; setId++) {
    const owned = ownedInSet(ownedRelics, setId);
    if (owned >= RELICS_PER_SET) continue;
    const set = RELIC_SETS[setId];
    const candidate = {
      setId,
      setName: set.name,
      owned,
      needed: RELICS_PER_SET - owned,
      bonusName: set.bonusName,
      bonusText: set.bonusText,
      text:
        'NEXT UPGRADE — ' + set.name + ' ' + owned + '/' + RELICS_PER_SET +
        ' → ' + set.bonusName + ', ' + set.bonusText +
        ' (' + (RELICS_PER_SET - owned) + ' pieces left)',
    };
    if (!best || candidate.needed < best.needed) best = candidate;
  }
  if (!best) {
    return {
      setId: -1,
      setName: 'Grand Orrery',
      owned: RELICS_PER_SET,
      needed: 0,
      bonusName: 'Grand Orrery',
      bonusText: 'every set complete',
      text: 'GRAND ORRERY COMPLETE — every set recovered',
    };
  }
  return best;
}

export function allRelicIds() {
  const ids = [];
  for (let relicId = 0; relicId < RELIC_SET_COUNT * RELICS_PER_SET; relicId++) ids.push(relicId);
  return ids;
}
