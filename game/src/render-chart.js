// Chart world drawing: engraved planets in bold washes, the brass
// orrery-ship with plume and drift trail, scan rings, hazard zones, site
// markers and course lines — all on pale parchment, all deterministic.
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  SCAN_RING_SECONDS,
} from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { driftReadoutFor } from './orrery-ship.js';
import { scanRingRadiusAt } from './scan-pulse.js';

export const PARCHMENT = '#f4ead2';
export const PARCHMENT_DEEP = '#e9d9b4';
export const INK = '#2e2620';
export const INK_SOFT = '#5a4a38';
export const BRASS = '#a87c2a';
export const BRASS_LIGHT = '#c9973f';
export const RED_INK = '#a33327';
export const CREAM = '#fdf6e0';

export function artRand(seed, index) {
  let hash = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 4294967296;
}

export function cameraFor(exp, region) {
  const halfW = region.w / 2;
  const halfH = region.h / 2;
  const camX = Math.max(halfW, Math.min(CHART_WIDTH - halfW, exp.ship.x));
  const camY = Math.max(halfH, Math.min(CHART_HEIGHT - halfH, exp.ship.y));
  return { x: camX, y: camY, viewX: region.x, viewY: region.y, viewW: region.w, viewH: region.h };
}

export function worldToScreen(camera, wx, wy) {
  return {
    x: camera.viewX + (wx - camera.x) + camera.viewW / 2,
    y: camera.viewY + (wy - camera.y) + camera.viewH / 2,
  };
}

export function drawEngravedPlanet(ctx, x, y, radius, kind, artSeed, options) {
  const opts = options || {};
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = kind.wash;
  ctx.fill();
  ctx.clip();
  const hatchGap = Math.max(6, kind.hatch * (radius / 30));
  ctx.strokeStyle = kind.ink;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = Math.max(1, radius / 26);
  const hatchAngle = artRand(artSeed, 1) * Math.PI;
  const cosA = Math.cos(hatchAngle);
  const sinA = Math.sin(hatchAngle);
  ctx.beginPath();
  for (let offset = -radius; offset <= radius; offset += hatchGap) {
    const px = x + -sinA * offset;
    const py = y + cosA * offset;
    ctx.moveTo(px - cosA * radius, py - sinA * radius);
    ctx.lineTo(px + cosA * radius, py + sinA * radius);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (kind.variantName === 'Banded') {
    ctx.fillStyle = kind.ink;
    ctx.globalAlpha = 0.28;
    for (let band = -2; band <= 2; band++) {
      const bandY = y + band * radius * 0.34 + (artRand(artSeed, band + 8) - 0.5) * radius * 0.1;
      ctx.fillRect(x - radius, bandY - radius * 0.07, radius * 2, radius * 0.14);
    }
    ctx.globalAlpha = 1;
  }
  if (kind.variantName === 'Pocked') {
    ctx.strokeStyle = kind.ink;
    ctx.lineWidth = Math.max(1.2, radius / 22);
    for (let i = 0; i < 6; i++) {
      const angle = artRand(artSeed, 20 + i) * Math.PI * 2;
      const dist = artRand(artSeed, 30 + i) * radius * 0.62;
      const craterR = radius * (0.1 + artRand(artSeed, 40 + i) * 0.13);
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist, craterR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(x - radius * 0.32, y - radius * 0.36, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,230,0.35)';
  ctx.fill();
  ctx.restore();
  if (kind.variantName === 'Ringed') {
    ctx.save();
    ctx.strokeStyle = kind.ink;
    ctx.lineWidth = Math.max(2, radius / 12);
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.45, radius * 0.42, -0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = Math.max(1.2, radius / 20);
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.62, radius * 0.48, -0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (kind.variantName === 'Twin-Mooned') {
    for (let i = 0; i < 2; i++) {
      const angle = artRand(artSeed, 60 + i) * Math.PI * 2;
      const mx = x + Math.cos(angle) * radius * 1.35;
      const my = y + Math.sin(angle) * radius * 1.05;
      const moonR = radius * (0.22 - i * 0.05);
      ctx.beginPath();
      ctx.arc(mx, my, moonR, 0, Math.PI * 2);
      ctx.fillStyle = kind.wash;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.5, radius / 20);
      ctx.stroke();
    }
  }
  if (kind.variantName === 'Aurora-Lit') {
    ctx.save();
    ctx.strokeStyle = '#3f9e6e';
    ctx.lineWidth = Math.max(2, radius / 10);
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y + radius * 0.2, radius * (1.08 + i * 0.14), Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.4, radius / 11);
  ctx.stroke();
  if (kind.typeName === 'Hollow') {
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = Math.max(2, radius / 14);
    ctx.stroke();
  }
  if (opts.charted) {
    ctx.beginPath();
    ctx.arc(x, y, radius + Math.max(3, radius / 9), 0, Math.PI * 2);
    ctx.strokeStyle = BRASS;
    ctx.lineWidth = Math.max(2, radius / 15);
    ctx.stroke();
  }
}

export function drawOrreryShip(ctx, x, y, heading, scale, plume, trail, time) {
  ctx.save();
  if (trail && trail.length > 1) {
    for (let i = 0; i < trail.length; i++) {
      const point = trail[i];
      const alpha = (i / trail.length) * 0.4;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(1.5, 4.5 * scale * (i / trail.length)), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(168,124,42,' + alpha.toFixed(3) + ')';
      ctx.fill();
    }
  }
  ctx.translate(x, y);
  ctx.rotate(heading);
  const flicker = 0.85 + 0.3 * Math.sin(time * 23);
  if (plume > 0.03) {
    const plumeLength = (26 + 44 * plume) * scale * flicker;
    ctx.beginPath();
    ctx.moveTo(-14 * scale, -7 * scale);
    ctx.lineTo(-14 * scale - plumeLength, 0);
    ctx.lineTo(-14 * scale, 7 * scale);
    ctx.closePath();
    ctx.fillStyle = '#d97b2f';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14 * scale, -4 * scale);
    ctx.lineTo(-14 * scale - plumeLength * 0.62, 0);
    ctx.lineTo(-14 * scale, 4 * scale);
    ctx.closePath();
    ctx.fillStyle = '#f2c14e';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-6 * scale, -6 * scale);
  ctx.lineTo(-26 * scale, -30 * scale);
  ctx.lineTo(-30 * scale, -4 * scale);
  ctx.closePath();
  ctx.fillStyle = '#e8dcc0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, 2.2 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6 * scale, 6 * scale);
  ctx.lineTo(-26 * scale, 30 * scale);
  ctx.lineTo(-30 * scale, 4 * scale);
  ctx.closePath();
  ctx.fillStyle = '#e8dcc0';
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.rotate(time * 0.35);
  ctx.beginPath();
  ctx.ellipse(0, 0, 30 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = Math.max(2, 3.2 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(30 * scale, 0, 3.4 * scale, 0, Math.PI * 2);
  ctx.fillStyle = BRASS_LIGHT;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, 15 * scale, 0, Math.PI * 2);
  ctx.fillStyle = BRASS_LIGHT;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, 2.6 * scale);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-4 * scale, -5 * scale, 5 * scale, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,246,220,0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15 * scale, 0);
  ctx.lineTo(30 * scale, -3.4 * scale);
  ctx.lineTo(30 * scale, 3.4 * scale);
  ctx.closePath();
  ctx.fillStyle = BRASS;
  ctx.fill();
  ctx.restore();
}

export function drawScanRing(ctx, x, y, radius, t) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(201,151,63,0.10)';
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, radius - 9), 0, Math.PI * 2);
  ctx.strokeStyle = BRASS_LIGHT;
  ctx.lineWidth = 2;
  ctx.stroke();
  const fade = Math.max(0, 1 - t / (SCAN_RING_SECONDS + 0.9));
  ctx.globalAlpha = 0.25 + 0.55 * fade;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.55, 0, Math.PI * 2);
  ctx.strokeStyle = BRASS_LIGHT;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawSiteMarker(ctx, x, y, siteKindId, scale) {
  const s = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 11 * s, 0, Math.PI * 2);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, 1.8 * s);
  ctx.stroke();
  ctx.strokeStyle = BRASS;
  ctx.fillStyle = BRASS;
  ctx.lineWidth = Math.max(1.4, 1.8 * s);
  if (siteKindId === 'observatory') {
    ctx.beginPath();
    ctx.arc(0, 2 * s, 6 * s, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6 * s, 5 * s);
    ctx.lineTo(6 * s, 5 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -3 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (siteKindId === 'cache' || siteKindId === 'garden-anchor') {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * 6.5 * s, Math.sin(angle) * 6.5 * s);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (siteKindId === 'signal-buoy' || siteKindId === 'ancient-gate') {
    ctx.beginPath();
    ctx.moveTo(0, -7 * s);
    ctx.lineTo(5 * s, 0);
    ctx.lineTo(0, 7 * s);
    ctx.lineTo(-5 * s, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (siteKindId === 'rogue-moon') {
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 * s, Math.PI * 0.35, Math.PI * 1.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.5 * s, 0, 4.5 * s, Math.PI * 1.5, Math.PI * 0.5);
    ctx.stroke();
  } else if (siteKindId === 'pilgrim-shrine') {
    ctx.beginPath();
    ctx.moveTo(0, -7 * s);
    ctx.lineTo(6 * s, 5 * s);
    ctx.lineTo(-6 * s, 5 * s);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-5 * s, -5 * s);
    ctx.lineTo(5 * s, 5 * s);
    ctx.moveTo(5 * s, -5 * s);
    ctx.lineTo(-5 * s, 5 * s);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHazardZone(ctx, zone, sx, sy, scale) {
  const kind = hazardKindById(zone.kindId);
  const radius = zone.radius * scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fillStyle = kind.colour + '2e';
  ctx.fill();
  ctx.strokeStyle = RED_INK;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([10, 7]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = RED_INK;
  ctx.font = '700 ' + Math.max(13, 17 * scale) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(kind.name.toUpperCase(), sx, sy - radius * 0.55);
  ctx.restore();
}

export function drawCourseLine(ctx, exp, camera) {
  if (!exp.course) return;
  const shipPoint = worldToScreen(camera, exp.ship.x, exp.ship.y);
  const coursePoint = worldToScreen(camera, exp.course.x, exp.course.y);
  ctx.save();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(shipPoint.x, shipPoint.y);
  ctx.lineTo(coursePoint.x, coursePoint.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  const r = 13;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(coursePoint.x + dx * r, coursePoint.y + dy * (r - 7));
    ctx.lineTo(coursePoint.x + dx * r, coursePoint.y + dy * r);
    ctx.lineTo(coursePoint.x + dx * (r - 7), coursePoint.y + dy * r);
    ctx.stroke();
  }
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(exp.course.distance + ' px · ' + exp.course.cost + ' starlight', coursePoint.x + 18, coursePoint.y - 14);
  ctx.restore();
}

function drawSectorGround(ctx, exp, camera, region) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.x, region.y, region.w, region.h);
  ctx.clip();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(region.x, region.y, region.w, region.h);
  for (const sector of exp.chart.sectors) {
    const topLeft = worldToScreen(camera, sector.rect.x0, sector.rect.y0);
    const bottomRight = worldToScreen(camera, sector.rect.x1, sector.rect.y1);
    if (bottomRight.x < region.x || topLeft.x > region.x + region.w) continue;
    if (bottomRight.y < region.y || topLeft.y > region.y + region.h) continue;
    ctx.fillStyle = sector.index % 2 === 0 ? 'rgba(201,151,63,0.05)' : 'rgba(90,74,56,0.05)';
    ctx.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
    ctx.strokeStyle = 'rgba(90,74,56,0.45)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 6]);
    ctx.strokeRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
    ctx.setLineDash([]);
    ctx.font = '700 19px Georgia, serif';
    ctx.fillStyle = 'rgba(90,74,56,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText(sector.name.toUpperCase(), Math.max(region.x + 10, topLeft.x + 12), Math.max(region.y + 24, topLeft.y + 24));
  }
  ctx.strokeStyle = 'rgba(90,74,56,0.35)';
  ctx.lineWidth = 1.3;
  const drawn = new Set();
  for (const system of exp.chart.systems) {
    if (!system.revealed) continue;
    const from = worldToScreen(camera, system.x, system.y);
    for (const neighbourId of system.neighbours) {
      const key = Math.min(system.id, neighbourId) + '-' + Math.max(system.id, neighbourId);
      if (drawn.has(key)) continue;
      drawn.add(key);
      const neighbour = exp.chart.systems[neighbourId];
      if (!neighbour.revealed) continue;
      const to = worldToScreen(camera, neighbour.x, neighbour.y);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawStarChart(ctx, exp, region) {
  const camera = cameraFor(exp, region);
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.x, region.y, region.w, region.h);
  ctx.clip();
  drawSectorGround(ctx, exp, camera, region);
  for (const zone of exp.hazards) {
    if (!zone.revealed) continue;
    const point = worldToScreen(camera, zone.x, zone.y);
    if (point.x < region.x - zone.radius || point.x > region.x + region.w + zone.radius) continue;
    if (point.y < region.y - zone.radius || point.y > region.y + region.h + zone.radius) continue;
    drawHazardZone(ctx, zone, point.x, point.y, 1);
  }
  drawCourseLine(ctx, exp, camera);
  if (exp.scan && exp.scan.active) {
    const centre = worldToScreen(camera, exp.scan.cx, exp.scan.cy);
    drawScanRing(ctx, centre.x, centre.y, scanRingRadiusAt(exp.scan), exp.scan.t);
  }
  const labelled = exp.chart.systems
    .filter((system) => system.revealed)
    .map((system) => ({ system, dist: Math.hypot(system.x - exp.ship.x, system.y - exp.ship.y) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 4)
    .map((entry) => entry.system.id);
  for (const system of exp.chart.systems) {
    const point = worldToScreen(camera, system.x, system.y);
    if (point.x < region.x - 90 || point.x > region.x + region.w + 90) continue;
    if (point.y < region.y - 90 || point.y > region.y + region.h + 90) continue;
    if (!system.revealed) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(90,74,56,0.4)';
      ctx.fill();
      continue;
    }
    const kind = describeWorldKind(system.kindId);
    const radius = 24 + (system.artSeed % 19);
    drawEngravedPlanet(ctx, point.x, point.y, radius, kind, system.artSeed, { charted: system.charted });
    if (system.siteKindId) {
      drawSiteMarker(ctx, point.x + radius * 0.82, point.y - radius * 0.82, system.siteKindId, 1);
    }
    if (system.relicId !== null && !system.relicTaken) {
      ctx.save();
      ctx.translate(point.x, point.y - radius - 13);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = BRASS_LIGHT;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    }
    if (exp.scan && exp.scan.active && exp.scan.pingedIds.includes(system.id)) {
      const pulse = 1 + 0.12 * Math.sin(exp.time * 9);
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius * pulse + 7, 0, Math.PI * 2);
      ctx.strokeStyle = BRASS;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    if (labelled.includes(system.id)) {
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(point.x + radius * 0.7, point.y - radius * 0.7);
      ctx.lineTo(point.x + radius + 16, point.y - radius - 8);
      ctx.stroke();
      ctx.font = '700 20px Georgia, serif';
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      ctx.fillText(system.name, point.x + radius + 18, point.y - radius - 10);
      ctx.font = '16px Georgia, serif';
      ctx.fillStyle = INK_SOFT;
      ctx.fillText(kind.label, point.x + radius + 18, point.y - radius + 10);
    }
  }
  const remaining = exp.chart.systems.filter((system) => !system.charted);
  if (remaining.length > 0 && remaining.length <= 4 && exp.counters.systemsCharted >= 60) {
    for (const system of remaining) {
      if (!system.revealed) continue;
      const point = worldToScreen(camera, system.x, system.y);
      const dist = Math.round(Math.hypot(system.x - exp.ship.x, system.y - exp.ship.y));
      ctx.save();
      ctx.strokeStyle = BRASS;
      ctx.lineWidth = 3;
      const r = 52;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(point.x + dx * r, point.y + dy * (r - 16));
        ctx.lineTo(point.x + dx * r, point.y + dy * r);
        ctx.lineTo(point.x + dx * (r - 16), point.y + dy * r);
        ctx.stroke();
      }
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.fillText(dist + ' px', point.x, point.y + r + 22);
      ctx.restore();
    }
  }
  if (exp.fragmentCallout) {
    const target = exp.chart.systems[exp.fragmentCallout.systemId];
    const point = worldToScreen(camera, target.x, target.y);
    ctx.save();
    ctx.strokeStyle = RED_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 18px Georgia, serif';
    ctx.fillStyle = RED_INK;
    ctx.textAlign = 'left';
    ctx.fillText('CHART FRAGMENT — ' + exp.fragmentCallout.distance + ' px', point.x + 40, point.y - 26);
    ctx.restore();
  }
  const shipPoint = worldToScreen(camera, exp.ship.x, exp.ship.y);
  const trailPoints = exp.ship.trail.map((point) => worldToScreen(camera, point.x, point.y));
  drawOrreryShip(ctx, shipPoint.x, shipPoint.y, exp.ship.heading, 1.65, exp.ship.plume, trailPoints, exp.time);
  const speed = Math.hypot(exp.ship.vx, exp.ship.vy);
  if (speed > 12) {
    const vectorLength = Math.min(120, speed * 0.55);
    const angle = Math.atan2(exp.ship.vy, exp.ship.vx);
    ctx.save();
    ctx.strokeStyle = RED_INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(shipPoint.x, shipPoint.y);
    ctx.lineTo(shipPoint.x + Math.cos(angle) * vectorLength, shipPoint.y + Math.sin(angle) * vectorLength);
    ctx.stroke();
    ctx.beginPath();
    const tipX = shipPoint.x + Math.cos(angle) * vectorLength;
    const tipY = shipPoint.y + Math.sin(angle) * vectorLength;
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(angle - 0.42) * 13, tipY - Math.sin(angle - 0.42) * 13);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(angle + 0.42) * 13, tipY - Math.sin(angle + 0.42) * 13);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(driftReadoutFor(exp.ship).text, region.x + 14, region.y + region.h - 14);
  ctx.restore();
  ctx.restore();
  return camera;
}

export function drawSurveyCloseUp(ctx, exp, region) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(region.x, region.y, region.w, region.h);
  ctx.clip();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(region.x, region.y, region.w, region.h);
  const system = exp.surveySystem || exp.lastSurveyedSystem;
  if (!system) {
    ctx.restore();
    return;
  }
  const kind = describeWorldKind(system.kindId);
  const centreX = region.x + region.w * 0.42;
  const centreY = region.y + region.h * 0.52;
  const radius = Math.max(300, region.h * 0.72);
  drawEngravedPlanet(ctx, centreX, centreY, radius, kind, system.artSeed, { charted: system.charted });
  const orbitAngle = exp.time * 0.22 + 0.7;
  const shipX = centreX + Math.cos(orbitAngle) * radius * 1.28;
  const shipY = centreY + Math.sin(orbitAngle) * radius * 0.72;
  ctx.save();
  ctx.strokeStyle = 'rgba(90,74,56,0.5)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.ellipse(centreX, centreY, radius * 1.28, radius * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  drawOrreryShip(ctx, shipX, shipY, orbitAngle + Math.PI / 2, 2.3, Math.max(0.35, exp.ship.plume), [], exp.time);
  const markers = [];
  if (system.siteKindId) markers.push({ siteKindId: system.siteKindId, label: 'this system' });
  const neighbours = exp.chart.systems
    .filter((other) => other.id !== system.id && other.revealed && other.siteKindId)
    .sort((a, b) => Math.hypot(a.x - system.x, a.y - system.y) - Math.hypot(b.x - system.x, b.y - system.y))
    .slice(0, 2);
  for (const neighbour of neighbours) markers.push({ siteKindId: neighbour.siteKindId, label: neighbour.name });
  markers.slice(0, 3).forEach((marker, index) => {
    const angle = -0.9 + index * 0.95;
    const mx = centreX + Math.cos(angle) * radius * 0.86;
    const my = centreY + Math.sin(angle) * radius * 0.86;
    drawSiteMarker(ctx, mx, my, marker.siteKindId, 1.5);
  });
  ctx.save();
  ctx.font = '700 30px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(system.name + ' — ' + kind.label, region.x + 18, region.y + 38);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = INK_SOFT;
  ctx.fillText(kind.note + ' · ' + sectorName(system.sector), region.x + 18, region.y + 66);
  ctx.restore();
  ctx.restore();
}

export function drawLiveChartInset(ctx, exp, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const scale = 0.75;
  const centreX = x + w / 2;
  const centreY = y + h / 2;
  for (const system of exp.chart.systems) {
    const sx = centreX + (system.x - exp.ship.x) * scale;
    const sy = centreY + (system.y - exp.ship.y) * scale;
    if (sx < x - 40 || sx > x + w + 40 || sy < y - 40 || sy > y + h + 40) continue;
    if (!system.revealed) {
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(90,74,56,0.45)';
      ctx.fill();
      continue;
    }
    const kind = describeWorldKind(system.kindId);
    drawEngravedPlanet(ctx, sx, sy, Math.max(18, (24 + (system.artSeed % 19)) * scale), kind, system.artSeed, { charted: system.charted });
  }
  drawOrreryShip(ctx, centreX, centreY, exp.ship.heading, 1.25, Math.max(0.3, exp.ship.plume), [], exp.time);
  ctx.restore();
  ctx.font = '700 15px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('LIVE CHART', x + 8, y + 20);
  ctx.restore();
}
