// World identity: the 12 world types and 5 surface variants that multiply
// into 60 kinds, plus the 24 x 24 name parts behind every chart label.
// A kind is (type, variant); deeper sectors draw the rarer types more often.
import {
  SURFACE_VARIANT_COUNT,
  WORLD_KIND_COUNT,
  WORLD_TYPE_COUNT,
} from './config.js';

export const WORLD_TYPES = [
  { name: 'Dune', wash: '#c98a2d', ink: '#5a3c10', rarity: 0, hatch: 9 },
  { name: 'Ashen', wash: '#8a8a86', ink: '#3a3a38', rarity: 1, hatch: 8 },
  { name: 'Ferric', wash: '#8a4b2a', ink: '#3c1f0e', rarity: 2, hatch: 8 },
  { name: 'Cinder', wash: '#b3402a', ink: '#4d1608', rarity: 3, hatch: 7 },
  { name: 'Brine', wash: '#1f7a7a', ink: '#0a3535', rarity: 4, hatch: 9 },
  { name: 'Rime', wash: '#9fd4d8', ink: '#2c5a60', rarity: 5, hatch: 10 },
  { name: 'Verdant', wash: '#3e7d3a', ink: '#173314', rarity: 6, hatch: 8 },
  { name: 'Bloom', wash: '#6fbf5a', ink: '#274d1c', rarity: 7, hatch: 9 },
  { name: 'Veil', wash: '#a79fc0', ink: '#443d5e', rarity: 8, hatch: 7 },
  { name: 'Tempest', wash: '#5a5f8a', ink: '#23263f', rarity: 9, hatch: 7 },
  { name: 'Prism', wash: '#7a4fa3', ink: '#331d4d', rarity: 10, hatch: 8 },
  { name: 'Hollow', wash: '#2e2a33', ink: '#f2e7c9', rarity: 11, hatch: 11 },
];

export const SURFACE_VARIANTS = [
  { name: 'Pocked', rarity: 0, note: 'crater fields' },
  { name: 'Banded', rarity: 1, note: 'striped weather' },
  { name: 'Ringed', rarity: 2, note: 'a bright ring' },
  { name: 'Twin-Mooned', rarity: 3, note: 'two small moons' },
  { name: 'Aurora-Lit', rarity: 4, note: 'polar curtains' },
];

export const NAME_STEMS = [
  'Alder', 'Bramble', 'Calder', 'Dusk', 'Ember', 'Flint', 'Garnet', 'Harrow',
  'Ilex', 'Juniper', 'Kestrel', 'Lantern', 'Marrow', 'Nettle', 'Onyx', 'Pell',
  'Quill', 'Rowan', 'Sable', 'Tarn', 'Umber', 'Vesper', 'Willow', 'Yarrow',
];

export const NAME_ENDINGS = [
  'Reach', 'Hollow', 'Crown', 'Drift', 'Verge', 'Spindle', 'Meridian', 'Anchor',
  'Lantern', 'Fallow', 'Summit', 'Harbour', 'Thicket', 'Cistern', 'Bastion', 'Meadow',
  'Needle', 'Cradle', 'Signal', 'Terrace', 'Vault', 'Watch', 'Yard', 'Zenith',
];

export function generateWorldName(stemIndex, endingIndex) {
  return NAME_STEMS[stemIndex] + ' ' + NAME_ENDINGS[endingIndex];
}

export function worldNameCombinationCount() {
  return NAME_STEMS.length * NAME_ENDINGS.length;
}

export function kindTypeIndex(kindId) {
  return Math.floor(kindId / SURFACE_VARIANT_COUNT);
}

export function kindVariantIndex(kindId) {
  return kindId % SURFACE_VARIANT_COUNT;
}

export function describeWorldKind(kindId) {
  const type = WORLD_TYPES[kindTypeIndex(kindId)];
  const variant = SURFACE_VARIANTS[kindVariantIndex(kindId)];
  return {
    kindId,
    typeName: type.name,
    variantName: variant.name,
    label: variant.name + ' ' + type.name,
    note: variant.note,
    wash: type.wash,
    ink: type.ink,
    hatch: type.hatch,
    typeRarity: type.rarity,
    variantRarity: variant.rarity,
  };
}

export function worldKindArtSeed(kindId, systemIndex) {
  return (kindId * 7919 + systemIndex * 104729 + 12345) >>> 0;
}

export function kindValueBase(kindId, valueBase, perTypeRarity, perVariantRarity) {
  const kind = describeWorldKind(kindId);
  return valueBase + kind.typeRarity * perTypeRarity + kind.variantRarity * perVariantRarity;
}

export function allKindIds() {
  const ids = [];
  for (let kindId = 0; kindId < WORLD_KIND_COUNT; kindId++) ids.push(kindId);
  return ids;
}

export function typeWeightForSector(typeRarity, sectorIndex) {
  const depthBias = sectorIndex / 7;
  return 1 + depthBias * typeRarity * 0.55;
}

export function kindTableShape() {
  return {
    types: WORLD_TYPES.length,
    variants: SURFACE_VARIANTS.length,
    kinds: WORLD_TYPE_COUNT * SURFACE_VARIANT_COUNT,
  };
}
