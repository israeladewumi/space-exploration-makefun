// BRASS ORRERY tuning: every count, cost and magnitude the game runs on.
// The six title numbers are computed here from their factors, so the title,
// the HUD counters and the verification script all read the same truth.
export const STAR_SYSTEM_COUNT = 8 * 9;
export const WORLD_KIND_COUNT = 12 * 5;
export const WORLD_NAME_COUNT = 24 * 24;
export const RELIC_COUNT = 6 * 8;
export const MEDAL_COUNT = 16 * 6;
export const HAZARD_COUNT = 9;
export const SITE_KIND_COUNT = 10;
export const RANK_COUNT = 8;

export const SECTOR_COUNT = 8;
export const SYSTEMS_PER_SECTOR = 9;
export const WORLD_TYPE_COUNT = 12;
export const SURFACE_VARIANT_COUNT = 5;
export const NAME_STEM_COUNT = 24;
export const NAME_ENDING_COUNT = 24;
export const RELIC_SET_COUNT = 6;
export const RELICS_PER_SET = 8;
export const MEDAL_CATEGORY_COUNT = 16;
export const MEDAL_TIER_COUNT = 6;

export const GAME_TITLE =
  'BRASS ORRERY: every scan spends starlight, so seeing further costs going further - 72 star systems, 60 world kinds, 48 relics, 9 hazards, 96 medals, 8 ranks';
export const HOOK_LINE = 'EVERY SCAN SPENDS STARLIGHT — seeing further costs going further.';
export const DEFAULT_SEED = 20261204;

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const SECTOR_WIDTH = 1100;
export const SECTOR_HEIGHT = 900;
export const CHART_COLUMNS = 4;
export const CHART_ROWS = 2;
export const CHART_WIDTH = SECTOR_WIDTH * CHART_COLUMNS;
export const CHART_HEIGHT = SECTOR_HEIGHT * CHART_ROWS;
export const SYSTEM_MIN_SEPARATION = 240;

export const STARTING_STARLIGHT = 2400;
export const STARLIGHT_CAP = 3000;
export const CACHE_REFILL = 700;
export const GARDEN_REFILL = 350;
export const RESCUE_STARLIGHT = 800;
export const RESERVE_WARNING_STARLIGHT = 250;
export const RESERVE_WARNING_WITH_BONUS = 450;

export const SCAN_STARLIGHT_COST = 90;
export const SCAN_COST_WITH_BONUS = 60;
export const SCAN_RADIUS = 520;
export const SCAN_RADIUS_WITH_BONUS = 680;
export const SCAN_RING_SECONDS = 1.2;
export const SCAN_COOLDOWN_SECONDS = 1;
export const HAZARD_WARNING_RANGE = 900;

export const SHIP_ACCELERATION = 120;
export const SHIP_MAX_SPEED = 260;
export const BRAKE_DECELERATION = 170;
export const THRUST_STARLIGHT_PER_SECOND = 22;
export const BRAKE_STARLIGHT_PER_SECOND = 14;
export const BOOST_BURN_MULTIPLIER = 2.2;
export const BOOST_ACCEL_MULTIPLIER = 1.8;
export const LOW_SPEED_DRAG_THRESHOLD = 30;
export const STRANDED_SPEED_THRESHOLD = 40;

export const SURVEY_SECONDS = 2.5;
export const SURVEY_RANGE = 110;
export const DOCK_RANGE = 120;

export const HULL_MAX = 100;
export const SHRINE_REPAIR = 30;
export const RESCUE_HULL = 50;
export const STRANDING_BANKED_LOSS_RATE = 0.15;
export const STRANDING_BANKED_LOSS_MINIMUM = 5000;
export const WRECK_BANKED_LOSS_RATE = 0.2;

export const ALIGNMENT_DEADLINE_SOL = 120;
export const SCANS_PER_SOL = 3;

export const KIND_VALUE_BASE = 600;
export const KIND_VALUE_PER_TYPE_RARITY = 300;
export const KIND_VALUE_PER_VARIANT_RARITY = 150;
export const RELIC_FIND_VALUE = 15000;
export const SET_COMPLETE_VALUE = 35000;
export const FIRST_IN_SECTOR_VALUE = 7500;
export const MAX_DISCOVERY_VALUE =
  KIND_VALUE_BASE + 11 * KIND_VALUE_PER_TYPE_RARITY + 4 * KIND_VALUE_PER_VARIANT_RARITY +
  RELIC_FIND_VALUE + SET_COMPLETE_VALUE + FIRST_IN_SECTOR_VALUE;
export const SECTOR_COMPLETE_BONUS_PER_SECTOR = 150000;
export const GRAND_ORRERY_BONUS = 1000000;
export const RISK_EXPOSURE_UNBANKED = 800000;

export const BONUS_SCAN_COST = SCAN_COST_WITH_BONUS;
export const BONUS_SCAN_RADIUS = SCAN_RADIUS_WITH_BONUS;
export const BONUS_HULL_DAMAGE_FACTOR = 0.6;
export const BONUS_SURVEY_TIME_FACTOR = 0.65;
export const BONUS_THRUST_BURN_FACTOR = 0.75;
export const BONUS_RESERVE_THRESHOLD = RESERVE_WARNING_WITH_BONUS;

export const ROUTE_FIXED_COST = 58;
export const ROUTE_PER_PX = 0.02;
export const ROUTE_SCAN_ALLOWANCE = 1;

export const SIM_STEP_SECONDS = 1 / 60;
export const AUTOPILOT_STEP_SECONDS = 1 / 30;
