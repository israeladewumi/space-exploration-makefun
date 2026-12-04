// World identity: the 12 world types and 5 surface variants that multiply
// into 60 kinds, plus the 24 x 24 name parts behind every chart label.
// A kind is (type, variant); deeper sectors draw the rarer types more often.
import { SURFACE_VARIANT_COUNT } from './config.js';

export const WORLD_TYPES = [
  { name: 'Dune', wash: '#c98a2d', ink: '#5a3c10', hatch: 9 }, { name: 'Ashen', wash: '#8a8a86', ink: '#3a3a38', hatch: 8 },
  { name: 'Ferric', wash: '#8a4b2a', ink: '#3c1f0e', hatch: 8 }, { name: 'Cinder', wash: '#b3402a', ink: '#4d1608', hatch: 7 },
  { name: 'Brine', wash: '#1f7a7a', ink: '#0a3535', hatch: 9 }, { name: 'Rime', wash: '#9fd4d8', ink: '#2c5a60', hatch: 10 },
  { name: 'Verdant', wash: '#3e7d3a', ink: '#173314', hatch: 8 }, { name: 'Bloom', wash: '#6fbf5a', ink: '#274d1c', hatch: 9 },
  { name: 'Veil', wash: '#a79fc0', ink: '#443d5e', hatch: 7 }, { name: 'Tempest', wash: '#5a5f8a', ink: '#23263f', hatch: 7 },
  { name: 'Prism', wash: '#7a4fa3', ink: '#331d4d', hatch: 8 }, { name: 'Hollow', wash: '#2e2a33', ink: '#f2e7c9', hatch: 11 },
];

export const SURFACE_VARIANTS = [
  { name: 'Pocked', note: 'crater fields' }, { name: 'Banded', note: 'striped weather' },
  { name: 'Ringed', note: 'a bright ring' }, { name: 'Twin-Mooned', note: 'two small moons' },
  { name: 'Aurora-Lit', note: 'polar curtains' },
];

export const NAME_STEMS = ['Alder', 'Bramble', 'Calder', 'Dusk', 'Ember', 'Flint', 'Garnet', 'Harrow', 'Ilex', 'Juniper', 'Kestrel', 'Lantern', 'Marrow', 'Nettle', 'Onyx', 'Pell', 'Quill', 'Rowan', 'Sable', 'Tarn', 'Umber', 'Vesper', 'Willow', 'Yarrow'];

export const NAME_ENDINGS = ['Reach', 'Hollow', 'Crown', 'Drift', 'Verge', 'Spindle', 'Meridian', 'Anchor', 'Lantern', 'Fallow', 'Summit', 'Harbour', 'Thicket', 'Cistern', 'Bastion', 'Meadow', 'Needle', 'Cradle', 'Signal', 'Terrace', 'Vault', 'Watch', 'Yard', 'Zenith'];

export function generateWorldName(stemIndex, endingIndex) {
  return NAME_STEMS[stemIndex] + ' ' + NAME_ENDINGS[endingIndex];
}

export function kindTypeIndex(kindId) { return Math.floor(kindId / SURFACE_VARIANT_COUNT); }

export function kindVariantIndex(kindId) { return kindId % SURFACE_VARIANT_COUNT; }

export function describeWorldKind(kindId) {
  const typeIndex = kindTypeIndex(kindId), variantIndex = kindVariantIndex(kindId);
  const type = WORLD_TYPES[typeIndex], variant = SURFACE_VARIANTS[variantIndex];
  return { kindId, typeName: type.name, variantName: variant.name, label: variant.name + ' ' + type.name, note: variant.note, wash: type.wash, ink: type.ink, hatch: type.hatch, typeRarity: typeIndex, variantRarity: variantIndex };
}

export function worldKindArtSeed(kindId, systemIndex) {
  return (kindId * 7919 + systemIndex * 104729 + 12345) >>> 0;
}

export function kindValueBase(kindId, valueBase, perTypeRarity, perVariantRarity) {
  const kind = describeWorldKind(kindId);
  return valueBase + kind.typeRarity * perTypeRarity + kind.variantRarity * perVariantRarity;
}

export function typeWeightForSector(typeRarity, sectorIndex) {
  return 1 + (sectorIndex / 7) * typeRarity * 0.55;
}
