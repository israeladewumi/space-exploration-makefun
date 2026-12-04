// The persistent HUD frame: brass-ruled parchment bands carrying the
// starlight figure, systems counter, SOL clock, discovery log, score math
// and controls footer on every screen, so every shot proves the game.
import {
  ALIGNMENT_DEADLINE_SOL,
  CANVAS_WIDTH,
  HOOK_LINE,
  STARLIGHT_CAP,
  STAR_SYSTEM_COUNT,
} from './config.js';
import { recentLogEntries } from './survey-discoveries.js';
import { hazardWarningFor } from './hazards.js';
import { formatScoreNumber } from './score.js';
import { EXPEDITION_RANKS, expeditionRankFor } from './medals.js';
import { nextUpgradeFor } from './relics.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, PARCHMENT_DEEP, RED_INK } from './render-chart.js';

export const SERIF = "Georgia, 'Times New Roman', serif";
export const NUMERALS = 'system-ui, sans-serif';

export function mainRegionFor(exp) {
  const banner = hazardWarningFor(exp) ? 44 : 0;
  return { x: 0, y: 112 + banner, w: 952, h: 488 - banner };
}

export function fitText(ctx, text, x, y, maxWidth, align) {
  const width = ctx.measureText(text).width;
  ctx.save();
  ctx.textAlign = align || 'left';
  if (width > maxWidth) {
    const scale = maxWidth / width;
    ctx.translate(x, y);
    ctx.scale(scale, 1);
    ctx.fillText(text, 0, 0);
  } else {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

export function drawSolClock(ctx, exp, x, y, maxWidth) {
  const alignmentIn = ALIGNMENT_DEADLINE_SOL - exp.sol;
  ctx.save();
  ctx.font = '700 36px ' + NUMERALS;
  ctx.fillStyle = alignmentIn <= 20 ? RED_INK : INK;
  fitText(ctx, 'SOL ' + exp.sol + ' · ALIGNMENT IN ' + alignmentIn + ' SOLS', x, y, maxWidth, 'right');
  ctx.restore();
}

export function drawHazardBanner(ctx, exp) {
  const warning = hazardWarningFor(exp);
  if (!warning) return null;
  ctx.save();
  ctx.fillStyle = '#f7e3d3';
  ctx.fillRect(0, 112, CANVAS_WIDTH, 44);
  ctx.strokeStyle = RED_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 156);
  ctx.lineTo(CANVAS_WIDTH, 156);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(26, 120);
  ctx.lineTo(44, 148);
  ctx.lineTo(8, 148);
  ctx.closePath();
  ctx.fillStyle = RED_INK;
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.font = '700 22px ' + NUMERALS;
  ctx.textAlign = 'center';
  ctx.fillText('!', 26, 144);
  ctx.fillStyle = RED_INK;
  ctx.font = '700 24px ' + SERIF;
  ctx.textAlign = 'left';
  ctx.fillText(warning.kind.name.toUpperCase() + (warning.inside ? ' — INSIDE THE ZONE' : ' AHEAD'), 58, 143);
  ctx.font = '700 36px ' + NUMERALS;
  ctx.textAlign = 'right';
  ctx.fillText(warning.distance + ' px', 1246, 146);
  ctx.font = '700 20px ' + NUMERALS;
  ctx.fillText('RISK ' + warning.risk, 1030, 143);
  ctx.restore();
  return warning;
}

export function drawDiscoveryLog(ctx, exp) {
  const x = 952;
  const y = 112;
  const w = 328;
  ctx.save();
  ctx.fillStyle = PARCHMENT_DEEP;
  ctx.fillRect(x, y, w, 488);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 488);
  ctx.stroke();
  ctx.font = '700 30px ' + SERIF;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', x + 16, y + 38);
  const entries = recentLogEntries(exp, 3);
  entries.forEach((entry, index) => {
    const entryY = y + 66 + index * 74;
    if (index === 0) {
      ctx.fillStyle = 'rgba(201,151,63,0.18)';
      ctx.fillRect(x + 8, entryY - 26, w - 16, 66);
      ctx.strokeStyle = BRASS;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, entryY + 40);
      ctx.lineTo(x + w - 8, entryY + 40);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x + 22, entryY - 8, 5, 0, Math.PI * 2);
    ctx.fillStyle = index === 0 ? BRASS : INK_SOFT;
    ctx.fill();
    ctx.font = (index === 0 ? '700 ' : '') + '24px ' + SERIF;
    ctx.fillStyle = index === 0 ? INK : INK_SOFT;
    fitText(ctx, entry.title, x + 36, entryY, w - 48, 'left');
    ctx.font = '19px ' + NUMERALS;
    ctx.fillStyle = INK_SOFT;
    fitText(ctx, entry.detail, x + 36, entryY + 24, w - 48, 'left');
  });
  ctx.font = '700 20px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.fillText(exp.counters.discoveriesLogged + ' finds', x + 16, y + 66 + 3 * 74 + 6);
  const rank = expeditionRankFor(exp);
  ctx.font = '700 20px ' + SERIF;
  ctx.fillText('EXPEDITION RANK', x + 16, y + 330);
  EXPEDITION_RANKS.forEach((rankDef, index) => {
    const rowY = y + 352 + index * 17;
    ctx.font = (index === rank.index ? '700 ' : '') + '14px ' + SERIF;
    ctx.fillStyle = index === rank.index ? RED_INK : INK_SOFT;
    ctx.fillText((index === rank.index ? '▸ ' : '  ') + rankDef.name, x + 18, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(formatScoreNumber(rankDef.threshold), x + w - 16, rowY);
    ctx.textAlign = 'left';
  });
  ctx.restore();
}

export function drawScoreMath(ctx, exp) {
  ctx.save();
  ctx.font = '700 40px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('SCORE ' + formatScoreNumber(exp.banked), 16, 648);
  ctx.font = '700 28px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  if (exp.lastScore) {
    ctx.fillText(exp.lastScore.mathText, 16, 682);
  } else {
    ctx.fillText('VALUE × DEPTH × RISK', 16, 682);
  }
  ctx.font = '700 20px ' + NUMERALS;
  ctx.fillStyle = exp.unbanked > 0 ? RED_INK : INK_SOFT;
  ctx.fillText(
    'UNBANKED ' + formatScoreNumber(exp.unbanked) + ' — bank at an observatory',
    16,
    708,
  );
  ctx.restore();
}

export function drawDiscoveryBurst(ctx, exp, region) {
  if (!exp.burst) return;
  const w = 560;
  const h = 92;
  const x = region.x + (region.w - w) / 2;
  const y = region.y + region.h - h - 54;
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '700 25px ' + SERIF;
  fitText(ctx, exp.burst.headline, x + w / 2, y + 38, w - 28, 'center');
  ctx.font = '700 23px ' + NUMERALS;
  ctx.fillStyle = RED_INK;
  fitText(ctx, exp.burst.detail, x + w / 2, y + 70, w - 28, 'center');
  ctx.restore();
}

export function drawScanChip(ctx, exp, region) {
  if (!exp.scan || !exp.scan.active) return;
  const camera = exp.camera;
  if (!camera) return;
  const shipX = camera.viewX + (exp.scan.cx - camera.x) + camera.viewW / 2;
  const shipY = camera.viewY + (exp.scan.cy - camera.y) + camera.viewH / 2;
  const ringRadius = exp.scan.radius * (1 - Math.pow(1 - Math.min(1, exp.scan.t / 1.2), 2));
  const chipX = Math.min(region.x + region.w - 300, shipX + ringRadius * 0.55);
  const chipY = Math.max(region.y + 14, shipY - ringRadius * 0.62);
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(chipX, chipY, 288, 40);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(chipX, chipY, 288, 40);
  ctx.font = '700 19px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(
    exp.scan.revealedCount + ' SYSTEMS REVEALED · −' + exp.scan.cost + ' STARLIGHT',
    chipX + 144,
    chipY + 27,
  );
  ctx.restore();
}

export function drawNextUpgradePanel(ctx, exp, x, y, w) {
  const upgrade = nextUpgradeFor(exp.ownedRelics);
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, y, w, 64);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(x, y, w, 64);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = '700 19px ' + SERIF;
  fitText(ctx, upgrade.text.split(' — ')[0] + ' — ' + upgrade.setName + ' ' + upgrade.owned + '/8', x + 12, y + 26, w - 24, 'left');
  ctx.font = '18px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  fitText(ctx, '→ ' + upgrade.bonusName + ', ' + upgrade.bonusText + (upgrade.needed > 0 ? ' (' + upgrade.needed + ' pieces left)' : ''), x + 12, y + 50, w - 24, 'left');
  ctx.restore();
  return upgrade;
}

export function drawHudFrame(ctx, exp) {
  ctx.save();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 112);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 112);
  ctx.lineTo(CANVAS_WIDTH, 112);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = '700 34px ' + SERIF;
  ctx.fillText('BRASS ORRERY', 16, 40);
  ctx.font = '700 28px ' + SERIF;
  const hookParts = HOOK_LINE.split(' — ');
  fitText(ctx, hookParts[0] + ' —', 16, 72, 452, 'left');
  fitText(ctx, hookParts[1], 16, 102, 452, 'left');
  ctx.font = '700 20px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  ctx.fillText('STARLIGHT (FUEL)', 486, 28);
  ctx.font = '700 48px ' + NUMERALS;
  ctx.fillStyle = exp.ship.starlight < exp.bonuses.reserveThreshold ? RED_INK : INK;
  ctx.fillText(formatScoreNumber(Math.round(exp.ship.starlight)), 486, 76);
  ctx.fillStyle = 'rgba(90,74,56,0.25)';
  ctx.fillRect(486, 86, 320, 14);
  const gaugeWidth = 320 * Math.max(0, Math.min(1, exp.ship.starlight / STARLIGHT_CAP));
  ctx.fillStyle = BRASS;
  ctx.fillRect(486, 86, gaugeWidth, 14);
  const reserveWidth = 320 * (exp.bonuses.reserveThreshold / STARLIGHT_CAP);
  ctx.strokeStyle = RED_INK;
  ctx.lineWidth = 1.4;
  for (let hx = 486 + 3; hx < 486 + reserveWidth; hx += 6) {
    ctx.beginPath();
    ctx.moveTo(hx, 99);
    ctx.lineTo(hx + 5, 87);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(486, 86, 320, 14);
  ctx.font = '700 24px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  ctx.fillText('HULL', 700, 28);
  ctx.fillStyle = 'rgba(90,74,56,0.25)';
  ctx.fillRect(700, 36, 120, 10);
  ctx.fillStyle = exp.ship.hull < 30 ? RED_INK : '#3e7d3a';
  ctx.fillRect(700, 36, 120 * Math.max(0, exp.ship.hull / 100), 10);
  ctx.strokeStyle = INK;
  ctx.strokeRect(700, 36, 120, 10);
  ctx.textAlign = 'right';
  ctx.font = '700 40px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.fillText('SYSTEMS ' + exp.counters.systemsCharted + '/' + STAR_SYSTEM_COUNT, 1264, 44);
  drawSolClock(ctx, exp, 1264, 82, 440);
  ctx.font = '700 30px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  ctx.fillText('MEDALS ' + exp.medalCount + '/96 · RELICS ' + exp.counters.relicsRecovered + '/48', 1264, 108);
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(0, 600, CANVAS_WIDTH, 120);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.lineTo(CANVAS_WIDTH, 600);
  ctx.stroke();
  drawScoreMath(ctx, exp);
  ctx.textAlign = 'center';
  ctx.font = '700 20px ' + NUMERALS;
  ctx.fillStyle = INK;
  fitText(ctx, exp.contextPrompt || '', 700, 636, 430, 'center');
  if (exp.survey) {
    ctx.fillStyle = 'rgba(90,74,56,0.25)';
    ctx.fillRect(560, 650, 280, 14);
    ctx.fillStyle = BRASS;
    ctx.fillRect(560, 650, 280 * exp.survey.progress, 14);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(560, 650, 280, 14);
  }
  ctx.font = '16px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  ctx.textAlign = 'right';
  ctx.fillText('WASD thrust · SPACE scan · hold E survey · SHIFT boost · X brake', 1264, 676);
  ctx.fillText('click plot course · M map/atlas · P pause · H help · N mute', 1264, 700);
  ctx.restore();
  drawHazardBanner(ctx, exp);
  drawDiscoveryLog(ctx, exp);
}

export function drawPanel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  if (title) {
    ctx.font = '700 30px ' + SERIF;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y + 42);
  }
  ctx.restore();
}

export function drawPauseOverlay(ctx, exp) {
  ctx.save();
  ctx.fillStyle = 'rgba(46,38,32,0.45)';
  ctx.fillRect(0, 112, 952, 488);
  drawPanel(ctx, 226, 216, 500, 250, 'PAUSED');
  ctx.font = '20px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText('The chart holds its breath.', 476, 300);
  ctx.fillText('P or Esc — resume', 476, 340);
  ctx.fillText(exp.confirmRestart ? 'Press R again to restart the expedition' : 'R — restart expedition', 476, 372);
  if (exp.confirmRestart) {
    ctx.fillStyle = RED_INK;
    ctx.fillText('Esc cancels. Meta progress is kept.', 476, 404);
  }
  ctx.restore();
}

export function drawHelpOverlay(ctx, exp) {
  ctx.save();
  ctx.fillStyle = 'rgba(46,38,32,0.45)';
  ctx.fillRect(0, 112, 952, 488);
  drawPanel(ctx, 96, 140, 760, 430, 'HOW TO FLY THE ORRERY');
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '700 22px ' + SERIF;
  ctx.fillText(HOOK_LINE, 130, 196);
  ctx.font = '19px ' + NUMERALS;
  const lines = [
    'Chart all 72 systems and recover 48 relics before SOL 120.',
    'WASD / arrows — thrust. Drift is free; braking costs starlight.',
    'SPACE — scan pulse (90 starlight). Reveals systems, sites, hazards.',
    'Hold E in range — survey a system: chart it, score VALUE × DEPTH × RISK.',
    'SHIFT — boost. X — brake to hold. Click — plot a course marker.',
    'M — cycle chart, star-map, atlas. P / Esc — pause. N — mute. R — restart.',
    'Caches refill starlight. Observatories bank points, refill and repair.',
    'Stranded or wrecked: rescue costs banked points and all unbanked points.',
    'Relic sets grant bonuses: cheaper scans, wider ring, plating and more.',
  ];
  lines.forEach((line, index) => {
    ctx.fillText(line, 130, 234 + index * 30);
  });
  ctx.font = '700 19px ' + NUMERALS;
  ctx.fillText('H or Esc — close', 130, 540);
  ctx.restore();
}

export function drawEndOverlay(ctx, exp) {
  const end = exp.endState;
  if (!end) return;
  ctx.save();
  ctx.fillStyle = 'rgba(46,38,32,0.5)';
  ctx.fillRect(0, 112, 952, 488);
  const titles = {
    victory: 'GRAND ORRERY COMPLETE',
    stranded: 'STRANDED',
    wrecked: 'WRECKED',
    alignment: 'ALIGNMENT MISSED',
  };
  drawPanel(ctx, 176, 186, 600, 320, titles[end.kind]);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '21px ' + NUMERALS;
  const rank = expeditionRankFor(exp);
  if (end.kind === 'victory') {
    ctx.fillText('All 72 systems charted. The rings turn as one.', 476, 270);
    ctx.fillText('Relics ' + exp.counters.relicsRecovered + '/48 · Medals ' + exp.medalCount + '/96', 476, 306);
    ctx.fillText('Final rank: ' + rank.name + ' · Score ' + formatScoreNumber(exp.banked), 476, 342);
  } else if (end.kind === 'stranded') {
    ctx.fillText('Starlight spent, drift spent. The chart goes quiet.', 476, 270);
    ctx.fillText('Rescue: −15% banked (min 5,000), unbanked lost,', 476, 306);
    ctx.fillText('towed to the nearest observatory with 800 starlight.', 476, 336);
  } else if (end.kind === 'wrecked') {
    ctx.fillText('The hull gives way. The orrery rings scatter.', 476, 270);
    ctx.fillText('Rescue: −20% banked, unbanked lost, hull patched to 50.', 476, 306);
  } else {
    ctx.fillText('SOL 120: the alignment passes with systems uncharted.', 476, 270);
    ctx.fillText('Charted ' + exp.counters.systemsCharted + '/72 · Relics ' + exp.counters.relicsRecovered + '/48', 476, 306);
  }
  ctx.font = '700 21px ' + NUMERALS;
  if (end.kind === 'stranded' || end.kind === 'wrecked') {
    ctx.fillText('ENTER — accept rescue', 476, 420);
  }
  ctx.fillText(exp.confirmRestart ? 'Press R again to restart' : 'R — restart expedition', 476, 456);
  ctx.restore();
}
