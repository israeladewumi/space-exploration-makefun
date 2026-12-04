// Chart world drawing: engraved planets in bold washes, the brass
// orrery-ship with plume and drift trail, scan rings, hazard zones, site
// markers and course lines — all on pale parchment, all deterministic.
import { CHART_HEIGHT, CHART_WIDTH, SCAN_RING_SECONDS } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { driftReadoutFor } from './orrery-ship.js';
import { scanRingRadiusAt } from './scan-pulse.js';

export const PARCHMENT='#f4ead2',PARCHMENT_DEEP='#e9d9b4',INK='#2e2620',INK_SOFT='#5a4a38';
export const BRASS='#a87c2a',BRASS_LIGHT='#c9973f',RED_INK='#a33327',CREAM='#fdf6e0';
const TAU=Math.PI*2,D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function artRand(seed,index){
  let hash=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
  hash=Math.imul(hash^(hash>>>15),0x85ebca6b);hash^=hash>>>13;
  return(hash>>>0)/4294967296;
}

export function cameraFor(e,region){
  const halfW=region.w/2,halfH=region.h/2;
  return{x:Math.max(halfW,Math.min(CHART_WIDTH-halfW,e.ship.x)),y:Math.max(halfH,Math.min(CHART_HEIGHT-halfH,e.ship.y)),viewX:region.x,viewY:region.y,viewW:region.w,viewH:region.h};
}

export function worldToScreen(camera,wx,wy){
  return{x:camera.viewX+(wx-camera.x)+camera.viewW/2,y:camera.viewY+(wy-camera.y)+camera.viewH/2};
}

function disc(ctx,x,y,r,fill,stroke,lw){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}
function ring(ctx,x,y,r,stroke,lw){disc(ctx,x,y,r,null,stroke,lw);}
function path(ctx,pts,close){
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);
  if(close)ctx.closePath();
}
function fillPath(ctx,pts,fill,stroke,lw){
  path(ctx,pts,true);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}
function text(ctx,str,x,y,font,fill,align){
  ctx.font=font;ctx.fillStyle=fill;ctx.textAlign=align||'left';ctx.fillText(str,x,y);
}
function ellipse(ctx,x,y,rx,ry,rot,stroke,lw){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,TAU);
  ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();
}

export function drawEngravedPlanet(ctx,x,y,radius,kind,artSeed,options){
  const opts=options||{};
  ctx.save();disc(ctx,x,y,radius,kind.wash,null,0);ctx.clip();
  ctx.strokeStyle=kind.ink;ctx.globalAlpha=0.34;ctx.lineWidth=Math.max(1,radius/26);
  const hatchAngle=artRand(artSeed,1)*Math.PI,cosA=Math.cos(hatchAngle),sinA=Math.sin(hatchAngle);
  ctx.beginPath();
  for(let offset=-radius;offset<=radius;offset+=Math.max(6,kind.hatch*(radius/30))){
    const px=x+-sinA*offset,py=y+cosA*offset;
    ctx.moveTo(px-cosA*radius,py-sinA*radius);ctx.lineTo(px+cosA*radius,py+sinA*radius);
  }
  ctx.stroke();ctx.globalAlpha=1;
  if(kind.variantName==='Banded'){
    ctx.fillStyle=kind.ink;ctx.globalAlpha=0.28;
    for(let band=-2;band<=2;band++){
      const bandY=y+band*radius*0.34+(artRand(artSeed,band+8)-0.5)*radius*0.1;
      ctx.fillRect(x-radius,bandY-radius*0.07,radius*2,radius*0.14);
    }
    ctx.globalAlpha=1;
  }
  if(kind.variantName==='Pocked'){
    for(let i=0;i<6;i++){
      const angle=artRand(artSeed,20+i)*TAU,dist=artRand(artSeed,30+i)*radius*0.62;
      ring(ctx,x+Math.cos(angle)*dist,y+Math.sin(angle)*dist,radius*(0.1+artRand(artSeed,40+i)*0.13),kind.ink,Math.max(1.2,radius/22));
    }
  }
  disc(ctx,x-radius*0.32,y-radius*0.36,radius*0.42,'rgba(255,250,230,0.35)',null,0);
  ctx.restore();
  if(kind.variantName==='Ringed'){
    ctx.save();
    ellipse(ctx,x,y,radius*1.45,radius*0.42,-0.32,kind.ink,Math.max(2,radius/12));
    ellipse(ctx,x,y,radius*1.62,radius*0.48,-0.32,BRASS,Math.max(1.2,radius/20));
    ctx.restore();
  }
  if(kind.variantName==='Twin-Mooned'){
    for(let i=0;i<2;i++){
      const angle=artRand(artSeed,60+i)*TAU;
      disc(ctx,x+Math.cos(angle)*radius*1.35,y+Math.sin(angle)*radius*1.05,radius*(0.22-i*0.05),kind.wash,INK,Math.max(1.5,radius/20));
    }
  }
  if(kind.variantName==='Aurora-Lit'){
    ctx.save();ctx.strokeStyle='#3f9e6e';ctx.lineWidth=Math.max(2,radius/10);ctx.globalAlpha=0.8;
    for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(x,y+radius*0.2,radius*(1.08+i*0.14),Math.PI*1.15,Math.PI*1.85);ctx.stroke();}
    ctx.restore();
  }
  ring(ctx,x,y,radius,INK,Math.max(2.4,radius/11));
  if(kind.typeName==='Hollow')ring(ctx,x,y,radius*0.78,CREAM,Math.max(2,radius/14));
  if(opts.charted)ring(ctx,x,y,radius+Math.max(3,radius/9),BRASS,Math.max(2,radius/15));
}

export function drawOrreryShip(ctx,x,y,heading,scale,plume,trail,time){
  ctx.save();
  if(trail&&trail.length>1){
    for(let i=0;i<trail.length;i++){
      disc(ctx,trail[i].x,trail[i].y,Math.max(1.5,4.5*scale*(i/trail.length)),'rgba(168,124,42,'+((i/trail.length)*0.4).toFixed(3)+')',null,0);
    }
  }
  ctx.translate(x,y);ctx.rotate(heading);
  const s=scale;
  if(plume>0.03){
    const plumeLength=(26+44*plume)*s*(0.85+0.3*Math.sin(time*23));
    fillPath(ctx,[[-14*s,-7*s],[-14*s-plumeLength,0],[-14*s,7*s]],'#d97b2f',null,0);
    fillPath(ctx,[[-14*s,-4*s],[-14*s-plumeLength*0.62,0],[-14*s,4*s]],'#f2c14e',null,0);
  }
  fillPath(ctx,[[-6*s,-6*s],[-26*s,-30*s],[-30*s,-4*s]],'#e8dcc0',INK,Math.max(1.6,2.2*s));
  fillPath(ctx,[[-6*s,6*s],[-26*s,30*s],[-30*s,4*s]],'#e8dcc0',INK,Math.max(1.6,2.2*s));
  ctx.save();ctx.rotate(time*0.35);
  ellipse(ctx,0,0,30*s,11*s,0,BRASS,Math.max(2,3.2*s));
  disc(ctx,30*s,0,3.4*s,BRASS_LIGHT,null,0);ctx.restore();
  disc(ctx,0,0,15*s,BRASS_LIGHT,INK,Math.max(2,2.6*s));
  disc(ctx,-4*s,-5*s,5*s,'rgba(255,246,220,0.85)',null,0);
  fillPath(ctx,[[15*s,0],[30*s,-3.4*s],[30*s,3.4*s]],BRASS,null,0);
  ctx.restore();
}

export function drawScanRing(ctx,x,y,radius,t){
  ctx.save();
  disc(ctx,x,y,radius,'rgba(201,151,63,0.10)',BRASS,4);
  ring(ctx,x,y,Math.max(0,radius-9),BRASS_LIGHT,2);
  ctx.globalAlpha=0.25+0.55*Math.max(0,1-t/(SCAN_RING_SECONDS+0.9));
  ring(ctx,x,y,radius*0.55,BRASS_LIGHT,1.6);ctx.restore();
}

export function drawSiteMarker(ctx,x,y,siteKindId,scale){
  const s=scale||1;
  ctx.save();ctx.translate(x,y);
  disc(ctx,0,0,11*s,CREAM,INK,Math.max(1.4,1.8*s));
  ctx.strokeStyle=BRASS;ctx.fillStyle=BRASS;ctx.lineWidth=Math.max(1.4,1.8*s);
  if(siteKindId==='observatory'){
    ctx.beginPath();ctx.arc(0,2*s,6*s,Math.PI,0);ctx.stroke();
    path(ctx,[[-6*s,5*s],[6*s,5*s]],false);ctx.stroke();disc(ctx,0,-3*s,1.8*s,BRASS,null,0);
  }else if(siteKindId==='cache'||siteKindId==='garden-anchor'){
    ctx.beginPath();
    for(let i=0;i<4;i++){const angle=(i*Math.PI)/2;ctx.moveTo(0,0);ctx.lineTo(Math.cos(angle)*6.5*s,Math.sin(angle)*6.5*s);}
    ctx.stroke();disc(ctx,0,0,2*s,BRASS,null,0);
  }else if(siteKindId==='signal-buoy'||siteKindId==='ancient-gate'){
    path(ctx,[[0,-7*s],[5*s,0],[0,7*s],[-5*s,0]],true);ctx.stroke();
  }else if(siteKindId==='rogue-moon'){
    ctx.beginPath();ctx.arc(0,0,5.5*s,Math.PI*0.35,Math.PI*1.65);ctx.stroke();
    ctx.beginPath();ctx.arc(2.5*s,0,4.5*s,Math.PI*1.5,Math.PI*0.5);ctx.stroke();
  }else if(siteKindId==='pilgrim-shrine'){
    path(ctx,[[0,-7*s],[6*s,5*s],[-6*s,5*s]],true);ctx.stroke();
  }else{
    path(ctx,[[-5*s,-5*s],[5*s,5*s]],false);ctx.stroke();
    path(ctx,[[5*s,-5*s],[-5*s,5*s]],false);ctx.stroke();
  }
  ctx.restore();
}

export function drawHazardZone(ctx,zone,sx,sy,scale){
  const kind=hazardKindById(zone.kindId),radius=zone.radius*scale;
  ctx.save();ctx.beginPath();ctx.arc(sx,sy,radius,0,TAU);
  ctx.fillStyle=kind.colour+'2e';ctx.fill();
  ctx.strokeStyle=RED_INK;ctx.lineWidth=2.4;ctx.setLineDash([10,7]);ctx.stroke();ctx.setLineDash([]);
  text(ctx,kind.name.toUpperCase(),sx,sy-radius*0.55,'700 '+Math.max(13,17*scale)+'px Georgia, serif',RED_INK,'center');
  ctx.restore();
}

function cornerBrackets(ctx,cx,cy,r,inset,stroke,lw){
  ctx.strokeStyle=stroke;ctx.lineWidth=lw;
  for(const[dx,dy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){
    path(ctx,[[cx+dx*r,cy+dy*(r-inset)],[cx+dx*r,cy+dy*r],[cx+dx*(r-inset),cy+dy*r]],false);ctx.stroke();
  }
}

export function drawCourseLine(ctx,e,camera){
  if(!e.course)return;
  const shipPoint=worldToScreen(camera,e.ship.x,e.ship.y),coursePoint=worldToScreen(camera,e.course.x,e.course.y);
  ctx.save();ctx.strokeStyle=BRASS;ctx.lineWidth=2.4;ctx.setLineDash([9,7]);
  path(ctx,[[shipPoint.x,shipPoint.y],[coursePoint.x,coursePoint.y]],false);ctx.stroke();ctx.setLineDash([]);
  cornerBrackets(ctx,coursePoint.x,coursePoint.y,13,7,INK,2.4);
  text(ctx,e.course.distance+' px · '+e.course.cost+' starlight',coursePoint.x+18,coursePoint.y-14,'700 17px system-ui, sans-serif',INK,'left');
  ctx.restore();
}

function clipRegion(ctx,region){ctx.beginPath();ctx.rect(region.x,region.y,region.w,region.h);ctx.clip();}

function drawSectorGround(ctx,e,camera,region){
  ctx.save();clipRegion(ctx,region);
  ctx.fillStyle=PARCHMENT;ctx.fillRect(region.x,region.y,region.w,region.h);
  for(const sector of e.chart.sectors){
    const tl=worldToScreen(camera,sector.rect.x0,sector.rect.y0),br=worldToScreen(camera,sector.rect.x1,sector.rect.y1);
    if(br.x<region.x||tl.x>region.x+region.w||br.y<region.y||tl.y>region.y+region.h)continue;
    ctx.fillStyle=sector.index%2===0?'rgba(201,151,63,0.05)':'rgba(90,74,56,0.05)';
    ctx.fillRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);
    ctx.strokeStyle='rgba(90,74,56,0.45)';ctx.lineWidth=1.6;ctx.setLineDash([3,6]);
    ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.setLineDash([]);
    text(ctx,sector.name.toUpperCase(),Math.max(region.x+10,tl.x+12),Math.max(region.y+24,tl.y+24),'700 19px Georgia, serif','rgba(90,74,56,0.75)','left');
  }
  ctx.strokeStyle='rgba(90,74,56,0.35)';ctx.lineWidth=1.3;
  const drawn=new Set();
  for(const sys of e.chart.systems){
    if(!sys.revealed)continue;
    const from=worldToScreen(camera,sys.x,sys.y);
    for(const neighbourId of sys.neighbours){
      const key=Math.min(sys.id,neighbourId)+'-'+Math.max(sys.id,neighbourId);
      if(drawn.has(key))continue;drawn.add(key);
      const neighbour=e.chart.systems[neighbourId];
      if(!neighbour.revealed)continue;
      const to=worldToScreen(camera,neighbour.x,neighbour.y);
      path(ctx,[[from.x,from.y],[to.x,to.y]],false);ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawStarChart(ctx,e,region){
  const camera=cameraFor(e,region),W=(wx,wy)=>worldToScreen(camera,wx,wy);
  ctx.save();clipRegion(ctx,region);
  drawSectorGround(ctx,e,camera,region);
  for(const z of e.hazards){
    if(!z.revealed)continue;
    const point=W(z.x,z.y);
    if(point.x<region.x-z.radius||point.x>region.x+region.w+z.radius)continue;
    if(point.y<region.y-z.radius||point.y>region.y+region.h+z.radius)continue;
    drawHazardZone(ctx,z,point.x,point.y,1);
  }
  drawCourseLine(ctx,e,camera);
  if(e.scan&&e.scan.active){
    const centre=W(e.scan.cx,e.scan.cy);
    drawScanRing(ctx,centre.x,centre.y,scanRingRadiusAt(e.scan),e.scan.t);
  }
  const labelled=e.chart.systems.filter(sys=>sys.revealed)
    .map(sys=>({sys,dist:D(sys,e.ship)})).sort((a,b)=>a.dist-b.dist).slice(0,4).map(entry=>entry.sys.id);
  for(const sys of e.chart.systems){
    const point=W(sys.x,sys.y);
    if(point.x<region.x-90||point.x>region.x+region.w+90)continue;
    if(point.y<region.y-90||point.y>region.y+region.h+90)continue;
    if(!sys.revealed){disc(ctx,point.x,point.y,3.2,'rgba(90,74,56,0.4)',null,0);continue;}
    const kind=describeWorldKind(sys.kindId),radius=24+(sys.artSeed%19);
    drawEngravedPlanet(ctx,point.x,point.y,radius,kind,sys.artSeed,{charted:sys.charted});
    if(sys.siteKindId)drawSiteMarker(ctx,point.x+radius*0.82,point.y-radius*0.82,sys.siteKindId,1);
    if(sys.relicId!==null&&!sys.relicTaken){
      ctx.save();ctx.translate(point.x,point.y-radius-13);ctx.rotate(Math.PI/4);
      ctx.fillStyle=BRASS_LIGHT;ctx.fillRect(-5,-5,10,10);
      ctx.strokeStyle=INK;ctx.lineWidth=1.6;ctx.strokeRect(-5,-5,10,10);ctx.restore();
    }
    if(e.scan&&e.scan.active&&e.scan.pingedIds.includes(sys.id)){
      ring(ctx,point.x,point.y,radius*(1+0.12*Math.sin(e.time*9))+7,BRASS,2.2);
    }
    if(labelled.includes(sys.id)){
      ctx.strokeStyle=INK_SOFT;ctx.lineWidth=1.4;
      path(ctx,[[point.x+radius*0.7,point.y-radius*0.7],[point.x+radius+16,point.y-radius-8]],false);ctx.stroke();
      text(ctx,sys.name,point.x+radius+18,point.y-radius-10,'700 20px Georgia, serif',INK,'left');
      text(ctx,kind.label,point.x+radius+18,point.y-radius+10,'16px Georgia, serif',INK_SOFT,'left');
    }
  }
  const remaining=e.chart.systems.filter(sys=>!sys.charted);
  if(remaining.length>0&&remaining.length<=4&&e.counters.systemsCharted>=60){
    for(const sys of remaining){
      if(!sys.revealed)continue;
      const point=W(sys.x,sys.y);
      ctx.save();cornerBrackets(ctx,point.x,point.y,52,16,BRASS,3);
      text(ctx,Math.round(D(sys,e.ship))+' px',point.x,point.y+74,'700 19px system-ui, sans-serif',INK,'center');ctx.restore();
    }
  }
  if(e.fragmentCallout){
    const target=e.chart.systems[e.fragmentCallout.systemId],point=W(target.x,target.y);
    ctx.save();ring(ctx,point.x,point.y,34,RED_INK,2.6);
    text(ctx,'CHART FRAGMENT — '+e.fragmentCallout.distance+' px',point.x+40,point.y-26,'700 18px Georgia, serif',RED_INK,'left');ctx.restore();
  }
  const shipPoint=W(e.ship.x,e.ship.y);
  const trailPoints=e.ship.trail.map(p=>W(p.x,p.y));
  drawOrreryShip(ctx,shipPoint.x,shipPoint.y,e.ship.heading,1.65,e.ship.plume,trailPoints,e.time);
  const speed=Math.hypot(e.ship.vx,e.ship.vy);
  if(speed>12){
    const vectorLength=Math.min(120,speed*0.55),angle=Math.atan2(e.ship.vy,e.ship.vx);
    const tipX=shipPoint.x+Math.cos(angle)*vectorLength,tipY=shipPoint.y+Math.sin(angle)*vectorLength;
    ctx.save();ctx.strokeStyle=RED_INK;ctx.lineWidth=3;
    path(ctx,[[shipPoint.x,shipPoint.y],[tipX,tipY]],false);ctx.stroke();
    for(const off of[-0.42,0.42]){
      path(ctx,[[tipX,tipY],[tipX-Math.cos(angle+off)*13,tipY-Math.sin(angle+off)*13]],false);ctx.stroke();
    }
    ctx.restore();
  }
  text(ctx,driftReadoutFor(e.ship).text,region.x+14,region.y+region.h-14,'700 20px system-ui, sans-serif',INK,'left');
  ctx.restore();
  return camera;
}

export function drawSurveyCloseUp(ctx,e,region){
  ctx.save();clipRegion(ctx,region);
  ctx.fillStyle=PARCHMENT;ctx.fillRect(region.x,region.y,region.w,region.h);
  const sys=e.surveySystem||e.lastSurveyedSystem;
  if(!sys){ctx.restore();return;}
  const kind=describeWorldKind(sys.kindId);
  const centreX=region.x+region.w*0.4,centreY=region.y+region.h*0.52;
  const radius=Math.max(240,Math.min(300,region.h*0.54));
  drawEngravedPlanet(ctx,centreX,centreY,radius,kind,sys.artSeed,{charted:sys.charted});
  const orbitAngle=e.time*0.22+0.7;
  ctx.save();ctx.setLineDash([4,7]);
  ellipse(ctx,centreX,centreY,radius*1.28,radius*0.72,0,'rgba(90,74,56,0.5)',1.6);ctx.setLineDash([]);ctx.restore();
  drawOrreryShip(ctx,centreX+Math.cos(orbitAngle)*radius*1.28,centreY+Math.sin(orbitAngle)*radius*0.72,orbitAngle+Math.PI/2,2.3,Math.max(0.35,e.ship.plume),[],e.time);
  const markers=[];
  if(sys.siteKindId)markers.push({siteKindId:sys.siteKindId,label:'this system'});
  const neighbours=e.chart.systems.filter(other=>other.id!==sys.id&&other.revealed&&other.siteKindId)
    .sort((a,b)=>D(a,sys)-D(b,sys)).slice(0,2);
  for(const neighbour of neighbours)markers.push({siteKindId:neighbour.siteKindId,label:neighbour.name});
  markers.slice(0,3).forEach((marker,index)=>{
    const angle=-0.9+index*0.95;
    drawSiteMarker(ctx,centreX+Math.cos(angle)*radius*0.86,centreY+Math.sin(angle)*radius*0.86,marker.siteKindId,1.5);
  });
  ctx.fillStyle='rgba(253,246,224,0.92)';ctx.fillRect(region.x+10,region.y+8,470,66);
  ctx.strokeStyle=BRASS;ctx.lineWidth=2;ctx.strokeRect(region.x+10,region.y+8,470,66);
  text(ctx,sys.name+' — '+kind.label,region.x+20,region.y+38,'700 28px Georgia, serif',INK,'left');
  text(ctx,kind.note+' · '+sectorName(sys.sector),region.x+20,region.y+64,'19px Georgia, serif',INK_SOFT,'left');
  ctx.restore();
}

export function drawLiveChartInset(ctx,e,x,y,w,h){
  ctx.save();
  ctx.fillStyle=PARCHMENT;ctx.fillRect(x,y,w,h);
  ctx.strokeStyle=BRASS;ctx.lineWidth=2.4;ctx.strokeRect(x,y,w,h);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const scale=0.75,centreX=x+w/2,centreY=y+h/2;
  for(const sys of e.chart.systems){
    const sx=centreX+(sys.x-e.ship.x)*scale,sy=centreY+(sys.y-e.ship.y)*scale;
    if(sx<x-40||sx>x+w+40||sy<y-40||sy>y+h+40)continue;
    if(!sys.revealed){disc(ctx,sx,sy,2.4,'rgba(90,74,56,0.45)',null,0);continue;}
    drawEngravedPlanet(ctx,sx,sy,Math.max(18,(24+(sys.artSeed%19))*scale),describeWorldKind(sys.kindId),sys.artSeed,{charted:sys.charted});
  }
  drawOrreryShip(ctx,centreX,centreY,e.ship.heading,1.25,Math.max(0.3,e.ship.plume),[],e.time);
  ctx.restore();
  text(ctx,'LIVE CHART',x+8,y+20,'700 15px Georgia, serif',INK,'left');
  ctx.restore();
}
