// The persistent HUD frame: brass-ruled parchment bands carrying the
// starlight figure, systems counter, SOL clock, discovery log, score math
// and controls footer on every screen, so every shot proves the game.
import { ALIGNMENT_DEADLINE_SOL, CANVAS_WIDTH, HOOK_LINE, STARLIGHT_CAP, STAR_SYSTEM_COUNT } from './config.js';
import { recentLogEntries } from './survey-discoveries.js';
import { hazardWarningFor } from './hazards.js';
import { formatScoreNumber as F } from './score.js';
import { EXPEDITION_RANKS, expeditionRankFor } from './medals.js';
import { nextUpgradeFor } from './relics.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, PARCHMENT_DEEP, RED_INK } from './render-chart.js';

export const SERIF="Georgia, 'Times New Roman', serif",NUMERALS='system-ui, sans-serif';
const TAU=Math.PI*2;

export function mainRegionFor(e){
  const banner=hazardWarningFor(e)?44:0;
  return{x:0,y:112+banner,w:952,h:488-banner};
}

export function fitText(ctx,text,x,y,maxWidth,align){
  const width=ctx.measureText(text).width;
  ctx.save();ctx.textAlign=align||'left';
  if(width>maxWidth){ctx.translate(x,y);ctx.scale(maxWidth/width,1);ctx.fillText(text,0,0);}
  else ctx.fillText(text,x,y);
  ctx.restore();
}

function txt(ctx,str,x,y,font,fill,align){
  ctx.font=font;ctx.fillStyle=fill;ctx.textAlign=align||'left';ctx.fillText(str,x,y);
}
function box(ctx,x,y,w,h,fill,stroke,lw){
  if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.strokeRect(x,y,w,h);}
}
function rule(ctx,x0,y0,x1,y1,stroke,lw){
  ctx.strokeStyle=stroke;ctx.lineWidth=lw;
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
}
function gauge(ctx,x,y,w,h,frac,fill){
  box(ctx,x,y,w,h,'rgba(90,74,56,0.25)',null,0);
  box(ctx,x,y,w*Math.max(0,Math.min(1,frac)),h,fill,null,0);
  box(ctx,x,y,w,h,null,INK,1.6);
}

export function drawSolClock(ctx,e,x,y,maxWidth){
  const alignmentIn=ALIGNMENT_DEADLINE_SOL-e.sol;
  ctx.save();ctx.font='700 36px '+NUMERALS;
  ctx.fillStyle=alignmentIn<=20?RED_INK:INK;
  fitText(ctx,'SOL '+e.sol+' · ALIGNMENT IN '+alignmentIn+' SOLS',x,y,maxWidth,'right');
  ctx.restore();
}

export function drawHazardBanner(ctx,e){
  const w=hazardWarningFor(e);
  if(!w)return null;
  ctx.save();
  box(ctx,0,112,CANVAS_WIDTH,44,'#f7e3d3',null,0);
  rule(ctx,0,156,CANVAS_WIDTH,156,RED_INK,2);
  ctx.beginPath();ctx.moveTo(26,120);ctx.lineTo(44,148);ctx.lineTo(8,148);ctx.closePath();
  ctx.fillStyle=RED_INK;ctx.fill();
  txt(ctx,'!',26,144,'700 22px '+NUMERALS,CREAM,'center');
  txt(ctx,w.kind.name.toUpperCase()+(w.inside?' — INSIDE THE ZONE':' AHEAD'),58,143,'700 24px '+SERIF,RED_INK,'left');
  txt(ctx,w.distance+' px',1246,146,'700 36px '+NUMERALS,RED_INK,'right');
  txt(ctx,'RISK '+w.risk,1030,143,'700 20px '+NUMERALS,RED_INK,'right');
  ctx.restore();
  return w;
}

export function drawDiscoveryLog(ctx,e){
  const x=952,y=112,w=328;
  ctx.save();
  box(ctx,x,y,w,488,PARCHMENT_DEEP,null,0);
  rule(ctx,x,y,x,y+488,BRASS,2.4);
  txt(ctx,'DISCOVERY LOG',x+16,y+38,'700 30px '+SERIF,INK,'left');
  recentLogEntries(e,3).forEach((entry,index)=>{
    const entryY=y+66+index*74;
    if(index===0){
      box(ctx,x+8,entryY-26,w-16,66,'rgba(201,151,63,0.18)',null,0);
      rule(ctx,x+8,entryY+40,x+w-8,entryY+40,BRASS,2);
    }
    ctx.beginPath();ctx.arc(x+22,entryY-8,5,0,TAU);
    ctx.fillStyle=index===0?BRASS:INK_SOFT;ctx.fill();
    ctx.font=(index===0?'700 ':'')+'24px '+SERIF;
    ctx.fillStyle=index===0?INK:INK_SOFT;
    fitText(ctx,entry.title,x+36,entryY,w-48,'left');
    ctx.font='19px '+NUMERALS;ctx.fillStyle=INK_SOFT;
    fitText(ctx,entry.detail,x+36,entryY+24,w-48,'left');
  });
  txt(ctx,e.counters.discoveriesLogged+' finds',x+16,y+66+3*74+6,'700 20px '+NUMERALS,INK,'left');
  const rank=expeditionRankFor(e);
  txt(ctx,'EXPEDITION RANK',x+16,y+330,'700 20px '+SERIF,INK,'left');
  EXPEDITION_RANKS.forEach((rankDef,index)=>{
    const rowY=y+352+index*17;
    const font=(index===rank.index?'700 ':'')+'14px '+SERIF;
    const fill=index===rank.index?RED_INK:INK_SOFT;
    txt(ctx,(index===rank.index?'▸ ':'  ')+rankDef.name,x+18,rowY,font,fill,'left');
    txt(ctx,F(rankDef.threshold),x+w-16,rowY,font,fill,'right');
  });
  ctx.restore();
}

export function drawScoreMath(ctx,e){
  ctx.save();
  txt(ctx,'SCORE '+F(e.banked),16,648,'700 40px '+NUMERALS,INK,'left');
  txt(ctx,e.lastScore?e.lastScore.mathText:'VALUE × DEPTH × RISK',16,682,'700 28px '+NUMERALS,INK_SOFT,'left');
  txt(ctx,'UNBANKED '+F(e.unbanked)+' — bank at an observatory',16,708,'700 20px '+NUMERALS,e.unbanked>0?RED_INK:INK_SOFT,'left');
  ctx.restore();
}

export function drawDiscoveryBurst(ctx,e,region){
  if(!e.burst)return;
  const w=560,h=92,x=region.x+(region.w-w)/2,y=region.y+region.h-h-54;
  ctx.save();
  box(ctx,x,y,w,h,CREAM,BRASS,3.4);
  box(ctx,x+5,y+5,w-10,h-10,null,INK,1.2);
  ctx.textAlign='center';ctx.fillStyle=INK;ctx.font='700 25px '+SERIF;
  fitText(ctx,e.burst.headline,x+w/2,y+38,w-28,'center');
  ctx.font='700 23px '+NUMERALS;ctx.fillStyle=RED_INK;
  fitText(ctx,e.burst.detail,x+w/2,y+70,w-28,'center');
  ctx.restore();
}

export function drawScanChip(ctx,e,region){
  if(!e.scan||!e.scan.active||!e.camera)return;
  const camera=e.camera;
  const shipX=camera.viewX+(e.scan.cx-camera.x)+camera.viewW/2;
  const shipY=camera.viewY+(e.scan.cy-camera.y)+camera.viewH/2;
  const ringRadius=e.scan.radius*(1-Math.pow(1-Math.min(1,e.scan.t/1.2),2));
  const chipX=Math.max(region.x+8,Math.min(region.x+region.w-336,shipX+ringRadius*0.55));
  const chipY=Math.max(region.y+14,shipY-ringRadius*0.62);
  let inRange=0;
  for(const sys of e.chart.systems)if(Math.hypot(sys.x-e.scan.cx,sys.y-e.scan.cy)<=e.scan.radius)inRange++;
  const label=e.scan.revealedCount>0
    ?e.scan.revealedCount+' SYSTEMS REVEALED · −'+e.scan.cost+' STARLIGHT'
    :inRange+' IN RANGE · −'+e.scan.cost+' STARLIGHT';
  ctx.save();
  box(ctx,chipX,chipY,320,40,CREAM,BRASS,2.4);
  ctx.font='700 19px '+NUMERALS;ctx.fillStyle=INK;
  fitText(ctx,label,chipX+160,chipY+27,300,'center');
  ctx.restore();
}

export function drawNextUpgradePanel(ctx,e,x,y,w){
  const upgrade=nextUpgradeFor(e.ownedRelics);
  ctx.save();
  box(ctx,x,y,w,64,CREAM,BRASS,2.4);
  ctx.fillStyle=INK;ctx.textAlign='left';ctx.font='700 19px '+SERIF;
  fitText(ctx,upgrade.text.split(' — ')[0]+' — '+upgrade.setName+' '+upgrade.owned+'/8',x+12,y+26,w-24,'left');
  ctx.font='18px '+NUMERALS;ctx.fillStyle=INK_SOFT;
  fitText(ctx,'→ '+upgrade.bonusName+', '+upgrade.bonusText+(upgrade.needed>0?' ('+upgrade.needed+' pieces left)':''),x+12,y+50,w-24,'left');
  ctx.restore();
  return upgrade;
}

export function drawHudFrame(ctx,e){
  const s=e.ship,c=e.counters;
  ctx.save();
  box(ctx,0,0,CANVAS_WIDTH,112,PARCHMENT,null,0);
  rule(ctx,0,112,CANVAS_WIDTH,112,BRASS,3);
  txt(ctx,'BRASS ORRERY',16,40,'700 34px '+SERIF,INK,'left');
  ctx.font='700 28px '+SERIF;ctx.fillStyle=INK;
  const hookParts=HOOK_LINE.split(' — ');
  fitText(ctx,hookParts[0]+' —',16,72,452,'left');
  fitText(ctx,hookParts[1],16,102,452,'left');
  txt(ctx,'STARLIGHT (FUEL)',486,28,'700 20px '+NUMERALS,INK_SOFT,'left');
  txt(ctx,F(Math.round(s.starlight)),486,76,'700 48px '+NUMERALS,s.starlight<e.bonuses.reserveThreshold?RED_INK:INK,'left');
  gauge(ctx,486,86,320,14,s.starlight/STARLIGHT_CAP,BRASS);
  const reserveWidth=320*(e.bonuses.reserveThreshold/STARLIGHT_CAP);
  for(let hx=486+3;hx<486+reserveWidth;hx+=6)rule(ctx,hx,99,hx+5,87,RED_INK,1.4);
  txt(ctx,'HULL',700,28,'700 24px '+NUMERALS,INK_SOFT,'left');
  gauge(ctx,700,36,120,10,s.hull/100,s.hull<30?RED_INK:'#3e7d3a');
  txt(ctx,'SYSTEMS '+c.systemsCharted+'/'+STAR_SYSTEM_COUNT,1264,44,'700 40px '+NUMERALS,INK,'right');
  drawSolClock(ctx,e,1264,82,440);
  txt(ctx,'MEDALS '+e.medalCount+'/96 · RELICS '+c.relicsRecovered+'/48',1264,108,'700 30px '+NUMERALS,INK_SOFT,'right');
  box(ctx,0,600,CANVAS_WIDTH,120,PARCHMENT,null,0);
  rule(ctx,0,600,CANVAS_WIDTH,600,BRASS,3);
  drawScoreMath(ctx,e);
  ctx.textAlign='center';ctx.font='700 20px '+NUMERALS;ctx.fillStyle=INK;
  fitText(ctx,e.contextPrompt||'',700,636,430,'center');
  if(e.survey)gauge(ctx,560,650,280,14,e.survey.progress,BRASS);
  txt(ctx,'WASD thrust · SPACE scan · hold E survey · SHIFT boost · X brake',1264,676,'16px '+NUMERALS,INK_SOFT,'right');
  txt(ctx,'click plot course · M map/atlas · P pause · H help · N mute',1264,700,'16px '+NUMERALS,INK_SOFT,'right');
  ctx.restore();
  drawHazardBanner(ctx,e);
  drawDiscoveryLog(ctx,e);
}

export function drawPanel(ctx,x,y,w,h,title){
  ctx.save();
  box(ctx,x,y,w,h,CREAM,BRASS,3);
  box(ctx,x+5,y+5,w-10,h-10,null,INK,1.2);
  if(title)txt(ctx,title,x+w/2,y+42,'700 30px '+SERIF,INK,'center');
  ctx.restore();
}

export function drawPauseOverlay(ctx,e){
  ctx.save();
  box(ctx,0,112,952,488,'rgba(46,38,32,0.45)',null,0);
  drawPanel(ctx,226,216,500,250,'PAUSED');
  const font='20px '+NUMERALS;
  txt(ctx,'The chart holds its breath.',476,300,font,INK,'center');
  txt(ctx,'P or Esc — resume',476,340,font,INK,'center');
  txt(ctx,e.confirmRestart?'Press R again to restart the expedition':'R — restart expedition',476,372,font,INK,'center');
  if(e.confirmRestart)txt(ctx,'Esc cancels. Meta progress is kept.',476,404,font,RED_INK,'center');
  ctx.restore();
}

export function drawHelpOverlay(ctx,e){
  ctx.save();
  box(ctx,0,112,952,488,'rgba(46,38,32,0.45)',null,0);
  drawPanel(ctx,96,140,760,430,'HOW TO FLY THE ORRERY');
  txt(ctx,HOOK_LINE,130,196,'700 22px '+SERIF,INK,'left');
  const lines=[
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
  lines.forEach((line,index)=>txt(ctx,line,130,234+index*30,'19px '+NUMERALS,INK,'left'));
  txt(ctx,'H or Esc — close',130,540,'700 19px '+NUMERALS,INK,'left');
  ctx.restore();
}

export function drawEndOverlay(ctx,e){
  const end=e.endState;
  if(!end)return;
  ctx.save();
  box(ctx,0,112,952,488,'rgba(46,38,32,0.5)',null,0);
  const titles={victory:'GRAND ORRERY COMPLETE',stranded:'STRANDED',wrecked:'WRECKED',alignment:'ALIGNMENT MISSED'};
  drawPanel(ctx,176,186,600,320,titles[end.kind]);
  const font='21px '+NUMERALS,rank=expeditionRankFor(e);
  if(end.kind==='victory'){
    txt(ctx,'All 72 systems charted. The rings turn as one.',476,270,font,INK,'center');
    txt(ctx,'Relics '+e.counters.relicsRecovered+'/48 · Medals '+e.medalCount+'/96',476,306,font,INK,'center');
    txt(ctx,'Final rank: '+rank.name+' · Score '+F(e.banked),476,342,font,INK,'center');
  }else if(end.kind==='stranded'){
    txt(ctx,'Starlight spent, drift spent. The chart goes quiet.',476,270,font,INK,'center');
    txt(ctx,'Rescue: −15% banked (min 5,000), unbanked lost,',476,306,font,INK,'center');
    txt(ctx,'towed to the nearest observatory with 800 starlight.',476,336,font,INK,'center');
  }else if(end.kind==='wrecked'){
    txt(ctx,'The hull gives way. The orrery rings scatter.',476,270,font,INK,'center');
    txt(ctx,'Rescue: −20% banked, unbanked lost, hull patched to 50.',476,306,font,INK,'center');
  }else{
    txt(ctx,'SOL 120: the alignment passes with systems uncharted.',476,270,font,INK,'center');
    txt(ctx,'Charted '+e.counters.systemsCharted+'/72 · Relics '+e.counters.relicsRecovered+'/48',476,306,font,INK,'center');
  }
  const bold='700 21px '+NUMERALS;
  if(end.kind==='stranded'||end.kind==='wrecked')txt(ctx,'ENTER — accept rescue',476,420,bold,INK,'center');
  txt(ctx,e.confirmRestart?'Press R again to restart':'R — restart expedition',476,456,bold,INK,'center');
  ctx.restore();
}
