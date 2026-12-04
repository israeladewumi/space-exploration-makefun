// Star-map and atlas screens: the whole chart at a glance with route
// pricing, and the catalog that proves the title's numbers — 60 world
// kinds, 48 relics in 6 sets, 96 medals, 8 ranks — all from live counters.
import { CHART_HEIGHT, CHART_WIDTH, RELICS_PER_SET, STAR_SYSTEM_COUNT, WORLD_KIND_COUNT } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { RELIC_SETS, completedSets, ownedInSet } from './relics.js';
import { EXPEDITION_RANKS, MEDAL_CATEGORIES, expeditionRankFor, tiersEarnedIn } from './medals.js';
import { formatScoreNumber } from './score.js';
import { BRASS, CREAM, INK, INK_SOFT, PARCHMENT, RED_INK, drawEngravedPlanet, drawLiveChartInset } from './render-chart.js';
import { NUMERALS, SERIF, drawNextUpgradePanel, fitText } from './render-hud.js';
const TAU=Math.PI*2;
function txt(ctx,str,x,y,font,fill,align){ctx.font=font;ctx.fillStyle=fill;ctx.textAlign=align||'left';ctx.fillText(str,x,y);}
function box(ctx,x,y,w,h,fill,stroke,lw){
  if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.strokeRect(x,y,w,h);}
}
function pip(ctx,x,y,r,earned,strokeEarned){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(earned){ctx.fillStyle=BRASS;ctx.fill();if(strokeEarned){ctx.strokeStyle=INK;ctx.lineWidth=1;ctx.stroke();}}
  else{ctx.strokeStyle='rgba(90,74,56,0.6)';ctx.lineWidth=1;ctx.stroke();}
}
function disc(ctx,x,y,r,fill,stroke,lw){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}

export function drawRoutePanel(ctx,exp,x,y,w){
  const comparison=exp.routeComparison;
  if(!comparison)return;
  const target=exp.chart.systems[comparison.targetSystemId];
  ctx.save();box(ctx,x,y,w,168,CREAM,BRASS,2.6);
  ctx.fillStyle=INK;ctx.textAlign='left';ctx.font='700 21px '+SERIF;
  fitText(ctx,'ROUTE TO '+target.name.toUpperCase(),x+14,y+30,w-28,'left');
  const drawRoute=(label,route,rowY)=>{
    ctx.font='700 20px '+NUMERALS;ctx.fillStyle=INK;
    let summary=label+' '+formatScoreNumber(route.cost)+' STARLIGHT';
    if(route.caches>0)summary+=' · '+route.caches+' CACHE';
    if(route.hazards.length>0)summary+=' · '+route.hazards.map(id=>hazardKindById(id).name.toUpperCase()).join(', ');
    fitText(ctx,summary,x+14,rowY,w-28,'left');
    ctx.font='16px '+NUMERALS;ctx.fillStyle=INK_SOFT;
    const legText=route.legs.map(leg=>leg.cost).join(' + ')+(route.scans>0?' + scan×'+route.scans:'');
    fitText(ctx,'legs '+legText+' · arrives '+formatScoreNumber(route.arrivalStarlight),x+14,rowY+22,w-28,'left');
    if(route.warning){
      ctx.font='700 16px '+NUMERALS;ctx.fillStyle=RED_INK;
      fitText(ctx,'⚠ '+route.warning.text,x+14,rowY+44,w-28,'left');
    }
  };
  drawRoute('ROUTE A',comparison.routeA,y+62);
  drawRoute('ROUTE B',comparison.routeB,y+122);
  ctx.restore();
}

export function drawStarMap(ctx,exp,region){
  ctx.save();box(ctx,region.x,region.y,region.w,region.h,PARCHMENT,null,0);
  const mapX=region.x+16,mapY=region.y+44,mapW=region.w-32,mapH=region.h-130;
  const scaleX=mapW/CHART_WIDTH,scaleY=mapH/CHART_HEIGHT;
  const toMap=(wx,wy)=>({x:mapX+wx*scaleX,y:mapY+wy*scaleY});
  txt(ctx,'STAR-MAP — '+exp.counters.systemsCharted+'/'+STAR_SYSTEM_COUNT+' CHARTED',region.x+16,region.y+30,'700 26px '+SERIF,INK,'left');
  for(const sector of exp.chart.sectors){
    const tl=toMap(sector.rect.x0,sector.rect.y0),br=toMap(sector.rect.x1,sector.rect.y1);
    box(ctx,tl.x,tl.y,br.x-tl.x,br.y-tl.y,sector.index%2===0?'rgba(201,151,63,0.07)':'rgba(90,74,56,0.06)','rgba(90,74,56,0.5)',1.2);
    txt(ctx,sector.name.toUpperCase(),tl.x+6,tl.y+16,'700 13px '+SERIF,INK_SOFT,'left');
  }
  ctx.strokeStyle='rgba(90,74,56,0.35)';ctx.lineWidth=1;
  const drawn=new Set();
  for(const system of exp.chart.systems){
    const from=toMap(system.x,system.y);
    for(const neighbourId of system.neighbours){
      const key=Math.min(system.id,neighbourId)+'-'+Math.max(system.id,neighbourId);
      if(drawn.has(key))continue;drawn.add(key);
      const to=toMap(exp.chart.systems[neighbourId].x,exp.chart.systems[neighbourId].y);
      ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();
    }
  }
  if(exp.routeComparison){
    const drawPath=(route,colour,width)=>{
      ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.beginPath();
      route.points.forEach((point,index)=>{
        const mapped=toMap(point.x,point.y);
        if(index===0)ctx.moveTo(mapped.x,mapped.y);else ctx.lineTo(mapped.x,mapped.y);
      });
      ctx.stroke();
    };
    drawPath(exp.routeComparison.routeA,BRASS,3);
    drawPath(exp.routeComparison.routeB,RED_INK,2);
  }
  for(const system of exp.chart.systems){
    const point=toMap(system.x,system.y);
    if(system.charted)disc(ctx,point.x,point.y,7,describeWorldKind(system.kindId).wash,BRASS,2);
    else if(system.revealed)disc(ctx,point.x,point.y,5.5,CREAM,INK,1.6);
    else disc(ctx,point.x,point.y,5.5,'rgba(90,74,56,0.35)',null,0);
    if(system.relicId!==null&&!system.relicTaken&&system.revealed)box(ctx,point.x-2.4,point.y-13,4.8,4.8,BRASS,null,0);
  }
  const shipPoint=toMap(exp.ship.x,exp.ship.y);
  disc(ctx,shipPoint.x,shipPoint.y,8,BRASS,INK,2);
  txt(ctx,'YOU',shipPoint.x+11,shipPoint.y+5,'700 14px '+NUMERALS,INK,'left');
  drawRoutePanel(ctx,exp,region.x+region.w-452,region.y+region.h-252,436);
  drawNextUpgradePanel(ctx,exp,region.x+region.w-452,region.y+region.h-80,436);
  drawLiveChartInset(ctx,exp,region.x+10,region.y+region.h-232,360,220);
  ctx.restore();
}

export function drawWorldAtlas(ctx,exp,region){
  ctx.save();box(ctx,region.x,region.y,region.w,region.h,PARCHMENT,null,0);
  txt(ctx,'WORLD ATLAS',region.x+16,region.y+32,'700 26px '+SERIF,INK,'left');
  txt(ctx,'MET '+exp.metKinds.size+'/'+WORLD_KIND_COUNT,region.x+region.w-16,region.y+42,'700 44px '+NUMERALS,INK,'right');
  const gridX=region.x+12,gridY=region.y+48,cellW=(region.w-24)/12,cellH=38;
  for(let kindId=0;kindId<WORLD_KIND_COUNT;kindId++){
    const cx=gridX+(kindId%12)*cellW+cellW/2,cy=gridY+Math.floor(kindId/12)*cellH+15;
    const kind=describeWorldKind(kindId),met=exp.metKinds.has(kindId);
    ctx.save();if(!met)ctx.globalAlpha=0.32;
    drawEngravedPlanet(ctx,cx,cy,14,kind,kindId*131+7,{});ctx.restore();
    ctx.font='10px '+SERIF;ctx.fillStyle=met?INK:INK_SOFT;
    fitText(ctx,kind.label,cx,cy+24,cellW-4,'center');
  }
  const ladderY=gridY+5*cellH+6;
  drawNextUpgradePanel(ctx,exp,region.x+12,ladderY,360);
  drawRelicSets(ctx,exp,region.x+12,ladderY+72,360,110);
  drawRankLadder(ctx,exp,region.x+384,ladderY,region.w-396,26);
  drawMedalWall(ctx,exp,region.x+384,ladderY+34,region.w-396,150);
  ctx.restore();
}

export function drawRelicSets(ctx,exp,x,y,w,h){
  ctx.save();
  txt(ctx,'RELICS '+exp.counters.relicsRecovered+'/48',x,y+16,'700 20px '+SERIF,INK,'left');
  const done=completedSets(exp.ownedRelics);
  RELIC_SETS.forEach((set,index)=>{
    const rowY=y+26+index*15,owned=ownedInSet(exp.ownedRelics,index);
    txt(ctx,set.name,x,rowY+9,'12px '+SERIF,done.includes(index)?RED_INK:INK,'left');
    for(let slot=0;slot<RELICS_PER_SET;slot++)pip(ctx,x+104+slot*14,rowY+5,5,slot<owned,true);
    if(done.includes(index))txt(ctx,set.bonusName,x+224,rowY+9,'700 10px '+NUMERALS,RED_INK,'left');
  });
  ctx.restore();
}

export function drawMedalWall(ctx,exp,x,y,w,h){
  ctx.save();
  txt(ctx,'MEDALS '+exp.medalCount+'/96',x,y+16,'700 20px '+SERIF,INK,'left');
  const colW=w/2;
  MEDAL_CATEGORIES.forEach((categoryDef,index)=>{
    const colX=x+Math.floor(index/8)*colW,rowY=y+26+(index%8)*15;
    const tiers=tiersEarnedIn(categoryDef,exp.counters[categoryDef.counterKey]||0);
    txt(ctx,categoryDef.name,colX,rowY+9,'10px '+SERIF,INK_SOFT,'left');
    for(let tier=0;tier<6;tier++)pip(ctx,colX+108+tier*12,rowY+5,4.2,tier<tiers,false);
  });
  ctx.restore();
}

export function drawRankLadder(ctx,exp,x,y,w,h){
  const rank=expeditionRankFor(exp);
  ctx.save();
  const stepW=w/EXPEDITION_RANKS.length;
  EXPEDITION_RANKS.forEach((rankDef,index)=>{
    const stepX=x+index*stepW;
    box(ctx,stepX+2,y,stepW-4,h,index===rank.index?BRASS:'rgba(201,151,63,0.18)',INK,1);
    ctx.font=(index===rank.index?'700 ':'')+'10px '+SERIF;
    ctx.fillStyle=index===rank.index?CREAM:INK;
    fitText(ctx,rankDef.name,stepX+stepW/2,y+13,stepW-6,'center');
    ctx.font='9px '+NUMERALS;
    fitText(ctx,formatScoreNumber(rankDef.threshold),stepX+stepW/2,y+24,stepW-6,'center');
  });
  ctx.restore();
}

export function drawOrreryAssembly(ctx,exp,x,y,w,h){
  ctx.save();box(ctx,x,y,w,h,CREAM,BRASS,2.6);
  txt(ctx,'GRAND ORRERY '+exp.counters.relicsRecovered+'/48',x+14,y+28,'700 20px '+SERIF,INK,'left');
  const centreX=x+84,centreY=y+h/2+14,done=completedSets(exp.ownedRelics);
  RELIC_SETS.forEach((set,index)=>{
    const owned=ownedInSet(exp.ownedRelics,index),ringRadius=18+index*11;
    ctx.beginPath();ctx.arc(centreX,centreY,ringRadius,0,TAU);
    ctx.strokeStyle=done.includes(index)?BRASS:'rgba(90,74,56,0.45)';
    ctx.lineWidth=done.includes(index)?3:1.6;ctx.stroke();
    for(let slot=0;slot<RELICS_PER_SET;slot++){
      const angle=(slot/RELICS_PER_SET)*TAU+index*0.4;
      pip(ctx,centreX+Math.cos(angle)*ringRadius,centreY+Math.sin(angle)*ringRadius,3.4,slot<owned,false);
    }
  });
  disc(ctx,centreX,centreY,10,BRASS,INK,1.6);
  const rank=expeditionRankFor(exp),font='17px '+NUMERALS;
  txt(ctx,'Rank: '+rank.name,x+180,y+56,font,INK_SOFT,'left');
  if(rank.nextThreshold!==null)txt(ctx,'Next: '+rank.nextName+' at '+formatScoreNumber(rank.nextThreshold),x+180,y+80,font,INK_SOFT,'left');
  txt(ctx,'Sets complete: '+done.length+'/6',x+180,y+104,font,INK_SOFT,'left');
  ctx.restore();
}
