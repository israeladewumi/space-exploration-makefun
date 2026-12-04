// The persistent HUD frame: starlight, systems, SOL clock, log, score math on every screen.
import { CANVAS_WIDTH, HOOK_LINE, SOL_DEADLINE, STARLIGHT_CAP, STAR_SYSTEM_COUNT } from './config.js';
import { hazardWarningFor } from './hazards.js';
import { formatScoreNumber as F } from './score.js';
import { RANKS, expeditionRankFor } from './medals.js';
import { nextUpgradeFor } from './relics.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, PARCHMENT_DEEP, RED_INK, box, fontFor, text as txt } from './render-chart.js';

const TAU=Math.PI*2;

export function mainRegionFor(e){
  const banner=hazardWarningFor(e)?44:0;
  return{x:0,y:112+banner,w:952,h:488-banner};
}

export function fitText(ctx,text,x,y,maxWidth,align){
  const width=ctx.measureText(text).width;
  ctx.textAlign=align||'left';
  if(width>maxWidth){ctx.save();ctx.translate(x,y);ctx.scale(maxWidth/width,1);ctx.fillText(text,0,0);ctx.restore();}
  else ctx.fillText(text,x,y);
}

function rule(ctx,x0,y0,x1,y1,stroke,lw){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();}
function gauge(ctx,x,y,w,h,frac,fill){
  box(ctx,x,y,w,h,'rgba(90,74,56,0.25)',null,0);box(ctx,x,y,w*Math.max(0,Math.min(1,frac)),h,fill,null,0);box(ctx,x,y,w,h,null,INK,1.6);
}

function drawHazardBanner(ctx,e){
  const w=hazardWarningFor(e);
  if(!w)return null;
  ctx.save();
  box(ctx,0,112,CANVAS_WIDTH,44,'#f7e3d3',null,0);rule(ctx,0,156,CANVAS_WIDTH,156,RED_INK,2);
  ctx.beginPath();ctx.moveTo(26,120);ctx.lineTo(44,148);ctx.lineTo(8,148);ctx.closePath();ctx.fillStyle=RED_INK;ctx.fill();
  txt(ctx,'!',26,144,fontFor(22,1,0),CREAM,'center');
  txt(ctx,w.kind.name.toUpperCase()+(w.inside?' — INSIDE THE ZONE':' AHEAD'),58,143,fontFor(24,1,1),RED_INK,'left');
  txt(ctx,w.distance+' px',1246,146,fontFor(36,1,0),RED_INK,'right');
  txt(ctx,'RISK '+w.risk,1030,143,fontFor(20,1,0),RED_INK,'right');
  ctx.restore();
  return w;
}

function drawDiscoveryLog(ctx,e){
  const x=952,y=112,w=328;
  ctx.save();
  box(ctx,x,y,w,488,PARCHMENT_DEEP,null,0);rule(ctx,x,y,x,y+488,BRASS,2.4);
  txt(ctx,'DISCOVERY LOG',x+16,y+38,fontFor(30,1,1),INK,'left');
  e.log.slice(-3).reverse().forEach((entry,index)=>{
    const entryY=y+66+index*74;
    if(index===0){box(ctx,x+8,entryY-26,w-16,66,'rgba(201,151,63,0.18)',null,0);rule(ctx,x+8,entryY+40,x+w-8,entryY+40,BRASS,2);}
    ctx.beginPath();ctx.arc(x+22,entryY-8,5,0,TAU);ctx.fillStyle=index===0?BRASS:INK_SOFT;ctx.fill();
    ctx.font=fontFor(24,index===0?1:0,1);ctx.fillStyle=index===0?INK:INK_SOFT;
    fitText(ctx,entry.title,x+36,entryY,w-48,'left');
    ctx.font=fontFor(19,0,0);ctx.fillStyle=INK_SOFT;fitText(ctx,entry.detail,x+36,entryY+24,w-48,'left');
  });
  txt(ctx,e.counters.finds+' finds',x+16,y+66+3*74+6,fontFor(20,1,0),INK,'left');
  const rank=expeditionRankFor(e);
  txt(ctx,'EXPEDITION RANK',x+16,y+330,fontFor(20,1,1),INK,'left');
  RANKS.forEach((rd,index)=>{
    const rowY=y+352+index*17,font=fontFor(14,index===rank.index?1:0,1),fill=index===rank.index?RED_INK:INK_SOFT;
    txt(ctx,(index===rank.index?'▸ ':'  ')+rd.name,x+18,rowY,font,fill,'left');
    txt(ctx,F(rd.need),x+w-16,rowY,font,fill,'right');
  });
  ctx.restore();
}

export function drawDiscoveryBurst(ctx,e,region){
  if(!e.burst)return;
  const w=560,h=92,x=region.x+(region.w-w)/2,y=region.y+region.h-h-54;
  box(ctx,x,y,w,h,CREAM,BRASS,3.4);box(ctx,x+5,y+5,w-10,h-10,null,INK,1.2);
  ctx.textAlign='center';ctx.fillStyle=INK;ctx.font=fontFor(25,1,1);fitText(ctx,e.burst.headline,x+w/2,y+38,w-28,'center');
  ctx.font=fontFor(23,1,0);ctx.fillStyle=RED_INK;fitText(ctx,e.burst.detail,x+w/2,y+70,w-28,'center');
}

export function drawScanChip(ctx,e,region){
  if(!e.scan||!e.scan.active||!e.camera)return;
  const camera=e.camera,shipX=camera.viewX+(e.scan.cx-camera.x)+camera.viewW/2,shipY=camera.viewY+(e.scan.cy-camera.y)+camera.viewH/2;
  const ringRadius=e.scan.radius*(1-Math.pow(1-Math.min(1,e.scan.t/1.2),2));
  const chipX=Math.max(region.x+8,Math.min(region.x+region.w-336,shipX+ringRadius*0.55)),chipY=Math.max(region.y+14,shipY-ringRadius*0.62);
  let inRange=0;
  for(const sys of e.chart.systems)if(Math.hypot(sys.x-e.scan.cx,sys.y-e.scan.cy)<=e.scan.radius)inRange++;
  const label=e.scan.revealedCount>0?e.scan.revealedCount+' SYSTEMS REVEALED · −'+e.scan.cost+' STARLIGHT':inRange+' IN RANGE · −'+e.scan.cost+' STARLIGHT';
  box(ctx,chipX,chipY,320,40,CREAM,BRASS,2.4);
  ctx.font=fontFor(19,1,0);ctx.fillStyle=INK;fitText(ctx,label,chipX+160,chipY+27,300,'center');
}

export function drawNextUpgradePanel(ctx,e,x,y,w){
  const upgrade=nextUpgradeFor(e.owned);
  ctx.save();
  box(ctx,x,y,w,64,CREAM,BRASS,2.4);
  ctx.fillStyle=INK;ctx.textAlign='left';ctx.font=fontFor(19,1,1);
  fitText(ctx,'NEXT UPGRADE — '+upgrade.setName+' '+upgrade.owned+'/8',x+12,y+26,w-24,'left');
  ctx.font=fontFor(18,0,0);ctx.fillStyle=INK_SOFT;
  fitText(ctx,'→ '+upgrade.bonus+', '+upgrade.detail+(upgrade.needed>0?' ('+upgrade.needed+' pieces left)':''),x+12,y+50,w-24,'left');
  ctx.restore();
  return upgrade;
}

export function drawHudFrame(ctx,e){
  const s=e.ship,c=e.counters,alignIn=SOL_DEADLINE-e.sol;
  ctx.save();
  box(ctx,0,0,CANVAS_WIDTH,112,PARCHMENT,null,0);rule(ctx,0,112,CANVAS_WIDTH,112,BRASS,3);
  txt(ctx,'BRASS ORRERY',16,40,fontFor(34,1,1),INK,'left');
  ctx.font=fontFor(28,1,1);ctx.fillStyle=INK;
  const hookParts=HOOK_LINE.split(' — ');
  fitText(ctx,hookParts[0]+' —',16,72,452,'left');fitText(ctx,hookParts[1],16,102,452,'left');
  txt(ctx,'STARLIGHT (FUEL)',486,28,fontFor(20,1,0),INK_SOFT,'left');
  txt(ctx,F(Math.round(s.starlight)),486,76,fontFor(48,1,0),s.starlight<e.bonuses.reserveThreshold?RED_INK:INK,'left');
  gauge(ctx,486,86,320,14,s.starlight/STARLIGHT_CAP,BRASS);
  for(let hx=489;hx<486+320*(e.bonuses.reserveThreshold/STARLIGHT_CAP);hx+=6)rule(ctx,hx,99,hx+5,87,RED_INK,1.4);
  txt(ctx,'HULL',700,28,fontFor(24,1,0),INK_SOFT,'left');
  gauge(ctx,700,36,120,10,s.hull/100,s.hull<30?RED_INK:'#3e7d3a');
  txt(ctx,'SYSTEMS '+c.charted+'/'+STAR_SYSTEM_COUNT,1264,44,fontFor(40,1,0),INK,'right');
  ctx.save();ctx.font=fontFor(36,1,0);ctx.fillStyle=alignIn<=20?RED_INK:INK;
  fitText(ctx,'SOL '+e.sol+' · ALIGNMENT IN '+alignIn+' SOLS',1264,82,440,'right');ctx.restore();
  txt(ctx,'MEDALS '+e.medalCount+'/96 · RELICS '+c.relics+'/48',1264,108,fontFor(30,1,0),INK_SOFT,'right');
  box(ctx,0,600,CANVAS_WIDTH,120,PARCHMENT,null,0);rule(ctx,0,600,CANVAS_WIDTH,600,BRASS,3);
  txt(ctx,'SCORE '+F(e.banked),16,648,fontFor(40,1,0),INK,'left');
  txt(ctx,e.lastScore?e.lastScore.mathText:'VALUE × DEPTH × RISK',16,682,fontFor(28,1,0),INK_SOFT,'left');
  txt(ctx,'UNBANKED '+F(e.unbanked)+' — bank at an observatory',16,708,fontFor(20,1,0),e.unbanked>0?RED_INK:INK_SOFT,'left');
  ctx.textAlign='center';ctx.font=fontFor(20,1,0);ctx.fillStyle=INK;
  fitText(ctx,e.prompt||'',700,636,430,'center');
  if(e.survey)gauge(ctx,560,650,280,14,e.survey.progress,BRASS);
  txt(ctx,'WASD thrust · SPACE scan · hold E survey · SHIFT boost · X brake',1264,676,fontFor(16,0,0),INK_SOFT,'right');
  txt(ctx,'click plot course · M map/atlas · P pause · H help · N mute',1264,700,fontFor(16,0,0),INK_SOFT,'right');
  ctx.restore();
  drawHazardBanner(ctx,e);drawDiscoveryLog(ctx,e);
}

function drawPanel(ctx,x,y,w,h,title){
  box(ctx,x,y,w,h,CREAM,BRASS,3);box(ctx,x+5,y+5,w-10,h-10,null,INK,1.2);
  if(title)txt(ctx,title,x+w/2,y+42,fontFor(30,1,1),INK,'center');
}

export function drawPauseOverlay(ctx,e){
  ctx.save();
  box(ctx,0,112,952,488,'rgba(46,38,32,0.45)',null,0);
  drawPanel(ctx,226,216,500,250,'PAUSED');
  const font=fontFor(20,0,0);
  txt(ctx,'The chart holds still.',476,300,font,INK,'center');
  txt(ctx,'P or Esc — resume',476,340,font,INK,'center');
  txt(ctx,e.confirm?'Press R again to restart':'R — restart',476,372,font,INK,'center');
  if(e.confirm)txt(ctx,'Esc cancels. Meta kept.',476,404,font,RED_INK,'center');
  ctx.restore();
}

export function drawHelpOverlay(ctx,e){
  box(ctx,0,112,952,488,'rgba(46,38,32,0.45)',null,0);
  drawPanel(ctx,96,140,760,430,'HOW TO FLY THE ORRERY');
  txt(ctx,HOOK_LINE,130,196,fontFor(22,1,1),INK,'left');
  const lines=[
    'Chart 72 systems, recover 48 relics, before SOL 120.',
    'WASD / arrows — thrust. Drift is free; braking costs starlight.',
    'SPACE — scan pulse (90 starlight): reveals systems and hazards.',
    'Hold E in range — survey: chart it, score VALUE × DEPTH × RISK.',
    'SHIFT — boost. X — brake. Click — plot a course marker.',
    'M — chart, star-map, atlas. P / Esc — pause. N — mute.',
    'Caches refill starlight. Observatories bank, refill, repair.',
    'Stranded or wrecked: rescue costs banked and unbanked points.',
    'Relic sets grant bonuses: cheaper scans, wider ring, plating.',
  ];
  lines.forEach((line,index)=>txt(ctx,line,130,234+index*30,fontFor(19,0,0),INK,'left'));
  txt(ctx,'H or Esc — close',130,540,fontFor(19,1,0),INK,'left');
}

export function drawEndOverlay(ctx,e){
  const end=e.endState;
  if(!end)return;
  box(ctx,0,112,952,488,'rgba(46,38,32,0.5)',null,0);
  const titles={victory:'GRAND ORRERY COMPLETE',stranded:'STRANDED',wrecked:'WRECKED',alignment:'ALIGNMENT MISSED'};
  drawPanel(ctx,176,186,600,320,titles[end.kind]);
  const font=fontFor(21,0,0),rank=expeditionRankFor(e),c=e.counters;
  const lines=end.kind==='victory'
    ?['All 72 systems charted. The rings turn as one.','Relics '+c.relics+'/48 · Medals '+e.medalCount+'/96','Final rank: '+rank.name+' · Score '+F(e.banked)]
    :end.kind==='stranded'
    ?['Starlight spent, drift spent. The chart goes quiet.','Rescue: −15% banked (min 5,000), unbanked lost,','towed to the nearest observatory, 800 starlight.']
    :end.kind==='wrecked'
    ?['The hull gives way. The orrery rings scatter.','Rescue: −20% banked, unbanked lost, hull to 50.']
    :['SOL 120: the alignment passes, systems uncharted.','Charted '+c.charted+'/72 · Relics '+c.relics+'/48'];
  lines.forEach((line,index)=>txt(ctx,line,476,270+index*36,font,INK,'center'));
  const bold=fontFor(21,1,0);
  if(end.kind==='stranded'||end.kind==='wrecked')txt(ctx,'ENTER — accept rescue',476,420,bold,INK,'center');
  txt(ctx,e.confirm?'Press R again to restart':'R — restart',476,456,bold,INK,'center');
}
