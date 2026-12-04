// Star-map and atlas screens: the whole chart at a glance with route
// pricing, and the catalog that proves the title's numbers — 60 world
// kinds, 48 relics in 6 sets, 96 medals, 8 ranks — all from live counters.
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  RELICS_PER_SET,
  STAR_SYSTEM_COUNT,
  WORLD_KIND_COUNT,
} from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { RELIC_SETS, completedSets, ownedInSet } from './relics.js';
import { EXPEDITION_RANKS, MEDAL_CATEGORIES, expeditionRankFor, tiersEarnedIn } from './medals.js';
import { formatScoreNumber } from './score.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, RED_INK, drawEngravedPlanet, drawLiveChartInset } from './render-chart.js';
import { NUMERALS, SERIF, drawNextUpgradePanel, fitText } from './render-hud.js';

export function drawRoutePanel(ctx, exp, x, y, w) {
  const comparison = exp.routeComparison;
  if (!comparison) return;
  const target = exp.chart.systems[comparison.targetSystemId];
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, y, w, 168);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x, y, w, 168);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.font = '700 21px ' + SERIF;
  fitText(ctx, 'ROUTE TO ' + target.name.toUpperCase(), x + 14, y + 30, w - 28, 'left');
  const drawRoute = (label, route, rowY) => {
    ctx.font = '700 20px ' + NUMERALS;
    ctx.fillStyle = INK;
    let summary = label + ' ' + formatScoreNumber(route.cost) + ' STARLIGHT';
    if (route.caches > 0) summary += ' · ' + route.caches + ' CACHE';
    if (route.hazards.length > 0) {
      summary += ' · ' + route.hazards.map((id) => hazardKindById(id).name.toUpperCase()).join(', ');
    }
    fitText(ctx, summary, x + 14, rowY, w - 28, 'left');
    ctx.font = '16px ' + NUMERALS;
    ctx.fillStyle = INK_SOFT;
    const legText = route.legs.map((leg) => leg.cost).join(' + ') + (route.scans > 0 ? ' + scan×' + route.scans : '');
    fitText(ctx, 'legs ' + legText + ' · arrives ' + formatScoreNumber(route.arrivalStarlight), x + 14, rowY + 22, w - 28, 'left');
    if (route.warning) {
      ctx.font = '700 16px ' + NUMERALS;
      ctx.fillStyle = RED_INK;
      fitText(ctx, '⚠ ' + route.warning.text, x + 14, rowY + 44, w - 28, 'left');
    }
  };
  drawRoute('ROUTE A', comparison.routeA, y + 62);
  drawRoute('ROUTE B', comparison.routeB, y + 122);
  ctx.restore();
}

export function drawStarMap(ctx, exp, region) {
  ctx.save();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(region.x, region.y, region.w, region.h);
  const mapX = region.x + 16;
  const mapY = region.y + 44;
  const mapW = region.w - 32;
  const mapH = region.h - 130;
  const scaleX = mapW / CHART_WIDTH;
  const scaleY = mapH / CHART_HEIGHT;
  const toMap = (wx, wy) => ({ x: mapX + wx * scaleX, y: mapY + wy * scaleY });
  ctx.font = '700 26px ' + SERIF;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('STAR-MAP — ' + exp.counters.systemsCharted + '/' + STAR_SYSTEM_COUNT + ' CHARTED', region.x + 16, region.y + 30);
  for (const sector of exp.chart.sectors) {
    const tl = toMap(sector.rect.x0, sector.rect.y0);
    const br = toMap(sector.rect.x1, sector.rect.y1);
    ctx.fillStyle = sector.index % 2 === 0 ? 'rgba(201,151,63,0.07)' : 'rgba(90,74,56,0.06)';
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeStyle = 'rgba(90,74,56,0.5)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.font = '700 13px ' + SERIF;
    ctx.fillStyle = INK_SOFT;
    ctx.fillText(sector.name.toUpperCase(), tl.x + 6, tl.y + 16);
  }
  ctx.strokeStyle = 'rgba(90,74,56,0.35)';
  ctx.lineWidth = 1;
  const drawn = new Set();
  for (const system of exp.chart.systems) {
    const from = toMap(system.x, system.y);
    for (const neighbourId of system.neighbours) {
      const key = Math.min(system.id, neighbourId) + '-' + Math.max(system.id, neighbourId);
      if (drawn.has(key)) continue;
      drawn.add(key);
      const neighbour = exp.chart.systems[neighbourId];
      const to = toMap(neighbour.x, neighbour.y);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }
  if (exp.routeComparison) {
    const drawPath = (route, colour, width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      route.points.forEach((point, index) => {
        const mapped = toMap(point.x, point.y);
        if (index === 0) ctx.moveTo(mapped.x, mapped.y);
        else ctx.lineTo(mapped.x, mapped.y);
      });
      ctx.stroke();
    };
    drawPath(exp.routeComparison.routeA, BRASS, 3);
    drawPath(exp.routeComparison.routeB, RED_INK, 2);
  }
  for (const system of exp.chart.systems) {
    const point = toMap(system.x, system.y);
    const kind = describeWorldKind(system.kindId);
    ctx.beginPath();
    ctx.arc(point.x, point.y, system.charted ? 7 : 5.5, 0, Math.PI * 2);
    if (system.charted) {
      ctx.fillStyle = kind.wash;
      ctx.fill();
      ctx.strokeStyle = BRASS;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (system.revealed) {
      ctx.fillStyle = CREAM;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(90,74,56,0.35)';
      ctx.fill();
    }
    if (system.relicId !== null && !system.relicTaken && system.revealed) {
      ctx.fillStyle = BRASS;
      ctx.fillRect(point.x - 2.4, point.y - 13, 4.8, 4.8);
    }
  }
  const shipPoint = toMap(exp.ship.x, exp.ship.y);
  ctx.beginPath();
  ctx.arc(shipPoint.x, shipPoint.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '700 14px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.fillText('YOU', shipPoint.x + 11, shipPoint.y + 5);
  drawRoutePanel(ctx, exp, region.x + region.w - 452, region.y + region.h - 252, 436);
  drawNextUpgradePanel(ctx, exp, region.x + region.w - 452, region.y + region.h - 80, 436);
  drawLiveChartInset(ctx, exp, region.x + 10, region.y + region.h - 232, 360, 220);
  ctx.restore();
}

export function drawWorldAtlas(ctx, exp, region) {
  ctx.save();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(region.x, region.y, region.w, region.h);
  const metCount = exp.metKinds.size;
  ctx.font = '700 26px ' + SERIF;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('WORLD ATLAS', region.x + 16, region.y + 32);
  ctx.font = '700 44px ' + NUMERALS;
  ctx.textAlign = 'right';
  ctx.fillText('MET ' + metCount + '/' + WORLD_KIND_COUNT, region.x + region.w - 16, region.y + 42);
  const gridX = region.x + 12;
  const gridY = region.y + 52;
  const cellW = (region.w - 24) / 12;
  const cellH = 52;
  for (let kindId = 0; kindId < WORLD_KIND_COUNT; kindId++) {
    const col = kindId % 12;
    const row = Math.floor(kindId / 12);
    const cx = gridX + col * cellW + cellW / 2;
    const cy = gridY + row * cellH + 20;
    const kind = describeWorldKind(kindId);
    const met = exp.metKinds.has(kindId);
    ctx.save();
    if (!met) ctx.globalAlpha = 0.32;
    drawEngravedPlanet(ctx, cx, cy, 17, kind, kindId * 131 + 7, {});
    ctx.restore();
    ctx.font = '10px ' + SERIF;
    ctx.fillStyle = met ? INK : INK_SOFT;
    ctx.textAlign = 'center';
    ctx.fillText(kind.label, cx, cy + 30);
  }
  const ladderY = gridY + 5 * cellH + 8;
  drawRankLadder(ctx, exp, region.x + 380, ladderY, region.w - 396, 30);
  drawNextUpgradePanel(ctx, exp, region.x + 380, ladderY + 38, 280);
  drawRelicSets(ctx, exp, region.x + 380, ladderY + 112, 280, 150);
  drawMedalWall(ctx, exp, region.x + 672, ladderY + 38, region.w - 688, 224);
  drawLiveChartInset(ctx, exp, region.x + 10, region.y + region.h - 232, 360, 220);
  ctx.restore();
}

export function drawRelicSets(ctx, exp, x, y, w, h) {
  ctx.save();
  ctx.font = '700 44px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(exp.counters.relicsRecovered + '/48', x, y + 34);
  ctx.font = '700 17px ' + SERIF;
  ctx.fillText('RELICS', x + 118, y + 34);
  const done = completedSets(exp.ownedRelics);
  RELIC_SETS.forEach((set, index) => {
    const rowY = y + 52 + index * 17;
    const owned = ownedInSet(exp.ownedRelics, set.id);
    ctx.font = '13px ' + SERIF;
    ctx.fillStyle = done.includes(set.id) ? RED_INK : INK;
    ctx.fillText(set.name, x, rowY + 10);
    for (let slot = 0; slot < RELICS_PER_SET; slot++) {
      const slotX = x + 108 + slot * 15;
      ctx.beginPath();
      ctx.arc(slotX, rowY + 6, 5.4, 0, Math.PI * 2);
      if (slot < owned) {
        ctx.fillStyle = BRASS;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(90,74,56,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    if (done.includes(set.id)) {
      ctx.font = '700 11px ' + NUMERALS;
      ctx.fillStyle = RED_INK;
      ctx.fillText(set.bonusName, x + 232, rowY + 10);
    }
  });
  ctx.restore();
}

export function drawMedalWall(ctx, exp, x, y, w, h) {
  ctx.save();
  ctx.font = '700 44px ' + NUMERALS;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(exp.medalCount + '/96', x, y + 34);
  ctx.font = '700 17px ' + SERIF;
  ctx.fillText('MEDALS', x + 118, y + 34);
  MEDAL_CATEGORIES.forEach((categoryDef, index) => {
    const rowY = y + 50 + index * 11;
    const tiers = tiersEarnedIn(categoryDef, exp.counters[categoryDef.counterKey] || 0);
    ctx.font = '10px ' + SERIF;
    ctx.fillStyle = INK_SOFT;
    ctx.fillText(categoryDef.name, x, rowY + 8);
    for (let tier = 0; tier < 6; tier++) {
      const pipX = x + 92 + tier * 13;
      ctx.beginPath();
      ctx.arc(pipX, rowY + 5, 4.4, 0, Math.PI * 2);
      if (tier < tiers) {
        ctx.fillStyle = BRASS;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(90,74,56,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  });
  ctx.restore();
}

export function drawRankLadder(ctx, exp, x, y, w, h) {
  const rank = expeditionRankFor(exp);
  ctx.save();
  const stepW = w / EXPEDITION_RANKS.length;
  EXPEDITION_RANKS.forEach((rankDef, index) => {
    const stepX = x + index * stepW;
    ctx.fillStyle = index === rank.index ? BRASS : 'rgba(201,151,63,0.18)';
    ctx.fillRect(stepX + 2, y, stepW - 4, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(stepX + 2, y, stepW - 4, h);
    ctx.font = (index === rank.index ? '700 ' : '') + '10px ' + SERIF;
    ctx.fillStyle = index === rank.index ? CREAM : INK;
    ctx.textAlign = 'center';
    fitText(ctx, rankDef.name, stepX + stepW / 2, y + 13, stepW - 6, 'center');
    ctx.font = '9px ' + NUMERALS;
    fitText(ctx, formatScoreNumber(rankDef.threshold), stepX + stepW / 2, y + 24, stepW - 6, 'center');
  });
  ctx.restore();
}

export function drawOrreryAssembly(ctx, exp, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x, y, w, h);
  ctx.font = '700 20px ' + SERIF;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('GRAND ORRERY ' + exp.counters.relicsRecovered + '/48', x + 14, y + 28);
  const centreX = x + 84;
  const centreY = y + h / 2 + 14;
  const done = completedSets(exp.ownedRelics);
  RELIC_SETS.forEach((set, index) => {
    const owned = ownedInSet(exp.ownedRelics, set.id);
    const ringRadius = 18 + index * 11;
    ctx.beginPath();
    ctx.arc(centreX, centreY, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = done.includes(set.id) ? BRASS : 'rgba(90,74,56,0.45)';
    ctx.lineWidth = done.includes(set.id) ? 3 : 1.6;
    ctx.stroke();
    for (let slot = 0; slot < RELICS_PER_SET; slot++) {
      const angle = (slot / RELICS_PER_SET) * Math.PI * 2 + index * 0.4;
      ctx.beginPath();
      ctx.arc(centreX + Math.cos(angle) * ringRadius, centreY + Math.sin(angle) * ringRadius, 3.4, 0, Math.PI * 2);
      if (slot < owned) {
        ctx.fillStyle = BRASS;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(90,74,56,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  });
  ctx.beginPath();
  ctx.arc(centreX, centreY, 10, 0, Math.PI * 2);
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const rank = expeditionRankFor(exp);
  ctx.font = '17px ' + NUMERALS;
  ctx.fillStyle = INK_SOFT;
  ctx.fillText('Rank: ' + rank.name, x + 180, y + 56);
  if (rank.nextThreshold !== null) {
    ctx.fillText('Next: ' + rank.nextName + ' at ' + formatScoreNumber(rank.nextThreshold), x + 180, y + 80);
  }
  ctx.fillText('Sets complete: ' + done.length + '/6', x + 180, y + 104);
  ctx.restore();
}

export function sectorProgressText(exp) {
  const parts = [];
  for (let sector = 0; sector < 8; sector++) {
    const charted = exp.chart.systems.filter((system) => system.sector === sector && system.charted).length;
    parts.push(sectorName(sector).split(' · ')[0] + ' ' + charted + '/9');
  }
  return parts.join(' · ');
}
