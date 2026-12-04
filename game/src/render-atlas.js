// Star-map and atlas: whole chart with route pricing; the catalog proving 60/48/96/8 from live counters.
import { CHART_HEIGHT, CHART_WIDTH, SET_SIZE, STAR_SYSTEM_COUNT, WORLD_KIND_COUNT } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { RELIC_SETS, completedSets, ownedInSet } from './relics.js';
import { MEDAL_CATEGORIES, RANKS, expeditionRankFor, tiersEarnedIn } from './medals.js';
import { formatScoreNumber } from './score.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, RED_INK, box, disc, drawEngravedPlanet, drawLiveChartInset, fontFor, text as txt } from './render-chart.js';
import { drawNextUpgradePanel, fitText } from './render-hud.js';
const TAU=Math.PI*2;
function pip(ctx,x,y,r,earned,strokeEarned){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(earned){ctx.fillStyle=BRASS;ctx.fill();if(strokeEarned){ctx.strokeStyle=INK;ctx.lineWidth=1;ctx.stroke();}}
  else{ctx.strokeStyle='rgba(90,74,56,0.6)';ctx.lineWidth=1;ctx.stroke();}
}
export function drawRoutePanel(ctx,e,x,y,w){
  const cmp=e.routeCmp;
  if(!cmp)return;
  const target=e.chart.systems[cmp.targetSystemId];
  ctx.save();box(ctx,x,y,w,168,CREAM,BRASS,2.6);
  ctx.fillStyle=INK;ctx.textAlign='left';ctx.font=fontFor(21,1,1);
  fitText(ctx,'ROUTE TO '+target.name.toUpperCase(),x+14,y+30,w-28,'left');
  const drawRoute=(label,route,rowY)=>{
    ctx.font=fontFor(20,1,0);ctx.fillStyle=INK;
    let summary=label+' '+formatScoreNumber(route.cost)+' STARLIGHT';
    if(route.caches>0)summary+=' · '+route.caches+' CACHE';
    if(route.hazards.length>0)summary+=' · '+route.hazards.map(id=>hazardKindById(id).name.toUpperCase()).join(', ');
    fitText(ctx,summary,x+14,rowY,w-28,'left');
    ctx.font=fontFor(16,0,0);ctx.fillStyle=INK_SOFT;
    fitText(ctx,'legs '+route.legs.map(leg=>leg.cost).join(' + ')+(route.scans>0?' + scan×'+route.scans:'')+' · arrives '+formatScoreNumber(route.arrival),x+14,rowY+22,w-28,'left');
    if(route.warning){ctx.font=fontFor(16,1,0);ctx.fillStyle=RED_INK;fitText(ctx,'⚠ '+route.warning.text,x+14,rowY+44,w-28,'left');}
  };
  drawRoute('ROUTE A',cmp.routeA,y+62);
  drawRoute('ROUTE B',cmp.routeB,y+122);
  ctx.restore();
}
export function drawStarMap(ctx,e,r){
  ctx.save();box(ctx,r.x,r.y,r.w,r.h,PARCHMENT,null,0);
  const mapX=r.x+16,mapY=r.y+44,mapW=r.w-32,mapH=r.h-130,scaleX=mapW/CHART_WIDTH,scaleY=mapH/CHART_HEIGHT;
  const toMap=(wx,wy)=>({x:mapX+wx*scaleX,y:mapY+wy*scaleY});
  txt(ctx,'STAR-MAP — '+e.counters.charted+'/'+STAR_SYSTEM_COUNT+' CHARTED',r.x+16,r.y+30,fontFor(26,1,1),INK,'left');
  for(const sector of e.chart.sectors){
    const tl=toMap(sector.rect.x0,sector.rect.y0),br=toMap(sector.rect.x1,sector.rect.y1);
    box(ctx,tl.x,tl.y,br.x-tl.x,br.y-tl.y,sector.index%2===0?'rgba(201,151,63,0.07)':'rgba(90,74,56,0.06)','rgba(90,74,56,0.5)',1.2);
    txt(ctx,sector.name.toUpperCase(),tl.x+6,tl.y+16,fontFor(13,1,1),INK_SOFT,'left');
  }
  ctx.strokeStyle='rgba(90,74,56,0.35)';ctx.lineWidth=1;const drawn=new Set();
  for(const sys of e.chart.systems){
    const from=toMap(sys.x,sys.y);
    for(const nbId of sys.links){
      const key=Math.min(sys.id,nbId)+'-'+Math.max(sys.id,nbId);
      if(drawn.has(key))continue;drawn.add(key);
      const to=toMap(e.chart.systems[nbId].x,e.chart.systems[nbId].y);
      ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();
    }
  }
  if(e.routeCmp){
    const drawPath=(route,colour,width)=>{
      ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.beginPath();
      route.points.forEach((point,index)=>{const mapped=toMap(point.x,point.y);index===0?ctx.moveTo(mapped.x,mapped.y):ctx.lineTo(mapped.x,mapped.y);});
      ctx.stroke();
    };
    drawPath(e.routeCmp.routeA,BRASS,3);drawPath(e.routeCmp.routeB,RED_INK,2);
  }
  for(const sys of e.chart.systems){
    const point=toMap(sys.x,sys.y);
    if(sys.charted)disc(ctx,point.x,point.y,7,describeWorldKind(sys.kindId).wash,BRASS,2);
    else if(sys.revealed)disc(ctx,point.x,point.y,5.5,CREAM,INK,1.6);
    else disc(ctx,point.x,point.y,5.5,'rgba(90,74,56,0.35)',null,0);
    if(sys.relicId!==null&&!sys.relicTaken&&sys.revealed)box(ctx,point.x-2.4,point.y-13,4.8,4.8,BRASS,null,0);
  }
  const sp=toMap(e.ship.x,e.ship.y);
  disc(ctx,sp.x,sp.y,8,BRASS,INK,2);txt(ctx,'YOU',sp.x+11,sp.y+5,fontFor(14,1,0),INK,'left');
  drawRoutePanel(ctx,e,r.x+r.w-452,r.y+r.h-252,436);
  drawNextUpgradePanel(ctx,e,r.x+r.w-452,r.y+r.h-80,436);
  drawLiveChartInset(ctx,e,r.x+10,r.y+r.h-232,360,220);
  ctx.restore();
}
export function drawWorldAtlas(ctx,e,r){
  ctx.save();box(ctx,r.x,r.y,r.w,r.h,PARCHMENT,null,0);
  txt(ctx,'WORLD ATLAS',r.x+16,r.y+32,fontFor(26,1,1),INK,'left');
  txt(ctx,'MET '+e.met.size+'/'+WORLD_KIND_COUNT,r.x+r.w-16,r.y+42,fontFor(44,1,0),INK,'right');
  const gridX=r.x+12,gridY=r.y+48,cellW=(r.w-24)/12,cellH=38;
  for(let kindId=0;kindId<WORLD_KIND_COUNT;kindId++){
    const cx=gridX+(kindId%12)*cellW+cellW/2,cy=gridY+Math.floor(kindId/12)*cellH+15;
    const kind=describeWorldKind(kindId),met=e.met.has(kindId);
    ctx.save();if(!met)ctx.globalAlpha=0.32;
    drawEngravedPlanet(ctx,cx,cy,14,kind,kindId*131+7,{});ctx.restore();
    ctx.font=fontFor(10,0,1);ctx.fillStyle=met?INK:INK_SOFT;
    fitText(ctx,kind.label,cx,cy+24,cellW-4,'center');
  }
  const ladderY=gridY+5*cellH+6;
  drawNextUpgradePanel(ctx,e,r.x+12,ladderY,360);
  drawRelicSets(ctx,e,r.x+12,ladderY+72,360);
  drawRankLadder(ctx,e,r.x+384,ladderY,r.w-396,26);
  drawMedalWall(ctx,e,r.x+384,ladderY+34,r.w-396);
  ctx.restore();
}
export function drawRelicSets(ctx,e,x,y,w){
  txt(ctx,'RELICS '+e.counters.relics+'/48',x,y+16,fontFor(20,1,1),INK,'left');
  const done=completedSets(e.owned);
  RELIC_SETS.forEach((set,index)=>{
    const rowY=y+26+index*15,owned=ownedInSet(e.owned,index);
    txt(ctx,set.name,x,rowY+9,fontFor(12,0,1),done.includes(index)?RED_INK:INK,'left');
    for(let slot=0;slot<SET_SIZE;slot++)pip(ctx,x+104+slot*14,rowY+5,5,slot<owned,true);
    if(done.includes(index))txt(ctx,set.bonus,x+224,rowY+9,fontFor(10,1,0),RED_INK,'left');
  });
}
export function drawMedalWall(ctx,e,x,y,w){
  txt(ctx,'MEDALS '+e.medalCount+'/96',x,y+16,fontFor(20,1,1),INK,'left');
  const colW=w/2;
  MEDAL_CATEGORIES.forEach((cat,index)=>{
    const colX=x+Math.floor(index/8)*colW,rowY=y+26+(index%8)*15;
    const tiers=tiersEarnedIn(cat,e.counters[cat.key]||0);
    txt(ctx,cat.name,colX,rowY+9,fontFor(10,0,1),INK_SOFT,'left');
    for(let tier=0;tier<6;tier++)pip(ctx,colX+108+tier*12,rowY+5,4.2,tier<tiers,false);
  });
}
export function drawRankLadder(ctx,e,x,y,w,h){
  const rank=expeditionRankFor(e),stepW=w/RANKS.length;
  RANKS.forEach((rd,index)=>{
    const stepX=x+index*stepW;
    box(ctx,stepX+2,y,stepW-4,h,index===rank.index?BRASS:'rgba(201,151,63,0.18)',INK,1);
    ctx.font=fontFor(10,index===rank.index?1:0,1);ctx.fillStyle=index===rank.index?CREAM:INK;
    fitText(ctx,rd.name,stepX+stepW/2,y+13,stepW-6,'center');
    ctx.font=fontFor(9,0,0);fitText(ctx,formatScoreNumber(rd.need),stepX+stepW/2,y+24,stepW-6,'center');
  });
}
export function drawOrreryAssembly(ctx,e,x,y,w,h){
  ctx.save();box(ctx,x,y,w,h,CREAM,BRASS,2.6);
  txt(ctx,'GRAND ORRERY '+e.counters.relics+'/48',x+14,y+28,fontFor(20,1,1),INK,'left');
  const cx=x+84,cy=y+h/2+14,done=completedSets(e.owned);
  RELIC_SETS.forEach((set,index)=>{
    const owned=ownedInSet(e.owned,index),rr=18+index*11;
    ctx.beginPath();ctx.arc(cx,cy,rr,0,TAU);
    ctx.strokeStyle=done.includes(index)?BRASS:'rgba(90,74,56,0.45)';
    ctx.lineWidth=done.includes(index)?3:1.6;ctx.stroke();
    for(let slot=0;slot<SET_SIZE;slot++){
      const angle=(slot/SET_SIZE)*TAU+index*0.4;
      pip(ctx,cx+Math.cos(angle)*rr,cy+Math.sin(angle)*rr,3.4,slot<owned,false);
    }
  });
  disc(ctx,cx,cy,10,BRASS,INK,1.6);
  const rank=expeditionRankFor(e),font=fontFor(17,0,0);
  txt(ctx,'Rank: '+rank.name,x+180,y+56,font,INK_SOFT,'left');
  if(rank.nextThreshold!==null)txt(ctx,'Next: '+rank.nextName+' at '+formatScoreNumber(rank.nextThreshold),x+180,y+80,font,INK_SOFT,'left');
  txt(ctx,'Sets: '+done.length+'/6',x+180,y+104,font,INK_SOFT,'left');
  ctx.restore();
}
