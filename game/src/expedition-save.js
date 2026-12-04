// Persistence: meta progress (best score, met kinds, expeditions finished)
// survives across runs, and a normal-play expedition can be resumed.
// Shot and autopilot modes never read saves; they start from the seed only.
const EXPEDITION_KEY = 'brass-orrery-expedition';
const META_KEY = 'brass-orrery-meta';

function storage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function saveExpedition(exp) {
  const store = storage();
  if (!store) return false;
  const data = {
    seed: exp.seed,
    sol: exp.sol,
    scansCastTotal: exp.scansCastTotal,
    banked: exp.banked,
    unbanked: exp.unbanked,
    ship: {
      x: exp.ship.x,
      y: exp.ship.y,
      starlight: exp.ship.starlight,
      hull: exp.ship.hull,
    },
    counters: exp.counters,
    ownedRelics: Array.from(exp.ownedRelics),
    log: exp.log.slice(-12),
    systems: exp.chart.systems.map((system) => ({
      revealed: system.revealed,
      charted: system.charted,
      siteUsed: system.siteUsed,
      relicTaken: system.relicTaken,
    })),
    hazards: exp.hazards.map((zone) => ({
      revealed: zone.revealed,
      weathered: zone.weathered,
      lureSprung: zone.lureSprung,
    })),
  };
  try {
    store.setItem(EXPEDITION_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadExpedition() {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(EXPEDITION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearExpedition() {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(EXPEDITION_KEY);
  } catch {
    // A storage failure only loses the resume point, never the run.
  }
}

export function defaultMetaProgress() {
  return {
    bestScore: 0,
    expeditionsCompleted: 0,
    metKinds: [],
    bestMedals: 0,
  };
}

export function saveMetaProgress(meta) {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function loadMetaProgress() {
  const store = storage();
  if (!store) return defaultMetaProgress();
  try {
    const raw = store.getItem(META_KEY);
    if (!raw) return defaultMetaProgress();
    const parsed = JSON.parse(raw);
    return {
      bestScore: parsed.bestScore || 0,
      expeditionsCompleted: parsed.expeditionsCompleted || 0,
      metKinds: Array.isArray(parsed.metKinds) ? parsed.metKinds : [],
      bestMedals: parsed.bestMedals || 0,
    };
  } catch {
    return defaultMetaProgress();
  }
}
