// Chart drawing: engraved planets, brass orrery-ship, scan rings, hazard zones, course lines.
import { CHART_HEIGHT, CHART_WIDTH, SCAN_RING } from './config.js';
import { describeWorldKind } from './world-kinds.js';
import { sectorName } from './star-chart.js';
import { hazardKindById } from './hazards.js';
import { driftReadoutFor } from './orrery-ship.js';
import { scanRingRadiusAt } from './scan-pulse.js';

export const PARCHMENT='#f4ead2',PARCHMENT_DEEP='#e9d9b4',INK='#2e2620',INK_SOFT='#5a4a38';
export const BRASS='#a87c2a',BRASS_LIGHT='#c9973f',RED_INK='#a33327',CREAM='#fdf6e0';
export function fontFor(px,bold,serif){return(bold?'700 ':'')+px+'px '+(serif?"Georgia, 'Times New Roman', serif":'system-ui, sans-serif');}
const TAU=Math.PI*2,D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function drawEngravedPlanet(ctx,x,y,rad,kind,artSeed,options){
  const opts=options||{};
  ctx.save();disc(ctx,x,y,rad,kind.wash,null,0);ctx.clip();
  ctx.strokeStyle=kind.ink;ctx.globalAlpha=0.34;ctx.lineWidth=Math.max(1,rad/26);
  const hatchAngle=artRand(artSeed,1)*Math.PI,cosA=Math.cos(hatchAngle),sinA=Math.sin(hatchAngle);
  ctx.beginPath();
  for(let offset=-rad;offset<=rad;offset+=Math.max(6,kind.hatch*(rad/30))){const px=x-sinA*offset,py=y+cosA*offset;ctx.moveTo(px-cosA*rad,py-sinA*rad);ctx.lineTo(px+cosA*rad,py+sinA*rad);}
  ctx.stroke();ctx.globalAlpha=1;
  if(kind.variantName==='Banded'){
    ctx.fillStyle=kind.ink;ctx.globalAlpha=0.28;
    for(let band=-2;band<=2;band++)ctx.fillRect(x-rad,y+band*rad*0.34+(artRand(artSeed,band+8)-0.5)*rad*0.1-rad*0.07,rad*2,rad*0.14);
    ctx.globalAlpha=1;
  }
  if(kind.variantName==='Pocked'){for(let i=0;i<6;i++){const angle=artRand(artSeed,20+i)*TAU,dist=artRand(artSeed,30+i)*rad*0.62;ring(ctx,x+Math.cos(angle)*dist,y+Math.sin(angle)*dist,rad*(0.1+artRand(artSeed,40+i)*0.13),kind.ink,Math.max(1.2,rad/22));}}
  disc(ctx,x-rad*0.32,y-rad*0.36,rad*0.42,'rgba(255,250,230,0.35)',null,0);
  ctx.restore();
  if(kind.variantName==='Ringed'){ellipse(ctx,x,y,rad*1.45,rad*0.42,-0.32,kind.ink,Math.max(2,rad/12));ellipse(ctx,x,y,rad*1.62,rad*0.48,-0.32,BRASS,Math.max(1.2,rad/20));}
  if(kind.variantName==='Twin-Mooned'){for(let i=0;i<2;i++){const angle=artRand(artSeed,60+i)*TAU;disc(ctx,x+Math.cos(angle)*rad*1.35,y+Math.sin(angle)*rad*1.05,rad*(0.22-i*0.05),kind.wash,INK,Math.max(1.5,rad/20));}}
  if(kind.variantName==='Aurora-Lit'){
    ctx.save();ctx.strokeStyle='#3f9e6e';ctx.lineWidth=Math.max(2,rad/10);ctx.globalAlpha=0.8;
    for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(x,y+rad*0.2,rad*(1.08+i*0.14),Math.PI*1.15,Math.PI*1.85);ctx.stroke();}
    ctx.restore();
  }
  ring(ctx,x,y,rad,INK,Math.max(2.4,rad/11));
  if(kind.typeName==='Hollow')ring(ctx,x,y,rad*0.78,CREAM,Math.max(2,rad/14));
  if(opts.charted)ring(ctx,x,y,rad+Math.max(3,rad/9),BRASS,Math.max(2,rad/15));
}

function artRand(seed,index){
  let hash=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
  hash=Math.imul(hash^(hash>>>15),0x85ebca6b);hash^=hash>>>13;
  return(hash>>>0)/4294967296;
}

function cameraFor(e,r){
  const halfW=r.w/2,halfH=r.h/2;
  return{x:Math.max(halfW,Math.min(CHART_WIDTH-halfW,e.ship.x)),y:Math.max(halfH,Math.min(CHART_HEIGHT-halfH,e.ship.y)),viewX:r.x,viewY:r.y,viewW:r.w,viewH:r.h};
}

function worldToScreen(camera,wx,wy){return{x:camera.viewX+(wx-camera.x)+camera.viewW/2,y:camera.viewY+(wy-camera.y)+camera.viewH/2};}

export function disc(ctx,x,y,r,fill,stroke,lw){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}
export function box(ctx,x,y,w,h,fill,stroke,lw){
  if(fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.strokeRect(x,y,w,h);}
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
export function text(ctx,str,x,y,font,fill,align){ctx.font=font;ctx.fillStyle=fill;ctx.textAlign=align||'left';ctx.fillText(str,x,y);}
function ellipse(ctx,x,y,rx,ry,rot,stroke,lw){ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,TAU);ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}

function drawOrreryShip(ctx,x,y,heading,scale,plume,trail,time){
  const s=scale;
  ctx.save();
  if(trail&&trail.length>1)trail.forEach((point,index)=>disc(ctx,point.x,point.y,Math.max(1.5,4.5*s*(index/trail.length)),'rgba(168,124,42,'+((index/trail.length)*0.4).toFixed(3)+')',null,0));
  ctx.translate(x,y);ctx.rotate(heading);
  if(plume>0.03){
    const plumeLength=(26+44*plume)*s*(0.85+0.3*Math.sin(time*23));
    fillPath(ctx,[[-14*s,-7*s],[-14*s-plumeLength,0],[-14*s,7*s]],'#d97b2f',null,0);
    fillPath(ctx,[[-14*s,-4*s],[-14*s-plumeLength*0.62,0],[-14*s,4*s]],'#f2c14e',null,0);
  }
  fillPath(ctx,[[-6*s,-6*s],[-26*s,-30*s],[-30*s,-4*s]],'#e8dcc0',INK,Math.max(1.6,2.2*s));
  fillPath(ctx,[[-6*s,6*s],[-26*s,30*s],[-30*s,4*s]],'#e8dcc0',INK,Math.max(1.6,2.2*s));
  ctx.save();ctx.rotate(time*0.35);ellipse(ctx,0,0,30*s,11*s,0,BRASS,Math.max(2,3.2*s));disc(ctx,30*s,0,3.4*s,BRASS_LIGHT,null,0);ctx.restore();
  disc(ctx,0,0,15*s,BRASS_LIGHT,INK,Math.max(2,2.6*s));disc(ctx,-4*s,-5*s,5*s,'rgba(255,246,220,0.85)',null,0);
  fillPath(ctx,[[15*s,0],[30*s,-3.4*s],[30*s,3.4*s]],BRASS,null,0);
  ctx.restore();
}

function drawScanRing(ctx,x,y,radius,t){
  ctx.save();disc(ctx,x,y,radius,'rgba(201,151,63,0.10)',BRASS,4);ring(ctx,x,y,Math.max(0,radius-9),BRASS_LIGHT,2);
  ctx.globalAlpha=0.25+0.55*Math.max(0,1-t/(SCAN_RING+0.9));ring(ctx,x,y,radius*0.55,BRASS_LIGHT,1.6);ctx.restore();
}

function drawSiteMarker(ctx,x,y,siteId,scale){
  const s=scale||1;
  ctx.save();ctx.translate(x,y);
  disc(ctx,0,0,11*s,CREAM,INK,Math.max(1.4,1.8*s));
  ctx.strokeStyle=BRASS;ctx.fillStyle=BRASS;ctx.lineWidth=Math.max(1.4,1.8*s);
  const glyph=(pts,close)=>{path(ctx,pts.map(p=>[p[0]*s,p[1]*s]),close);ctx.stroke();};
  if(siteId==='observatory'){ctx.beginPath();ctx.arc(0,2*s,6*s,Math.PI,0);ctx.stroke();glyph([[-6,5],[6,5]],false);disc(ctx,0,-3*s,1.8*s,BRASS,null,0);}
  else if(siteId==='cache'||siteId==='garden-anchor'){glyph([[0,-6.5],[0,6.5]],false);glyph([[-6.5,0],[6.5,0]],false);disc(ctx,0,0,2*s,BRASS,null,0);}
  else if(siteId==='signal-buoy'||siteId==='ancient-gate')glyph([[0,-7],[5,0],[0,7],[-5,0]],true);
  else if(siteId==='rogue-moon'){ctx.beginPath();ctx.arc(0,0,5.5*s,Math.PI*0.35,Math.PI*1.65);ctx.stroke();ctx.beginPath();ctx.arc(2.5*s,0,4.5*s,Math.PI*1.5,Math.PI*0.5);ctx.stroke();}
  else if(siteId==='pilgrim-shrine')glyph([[0,-7],[6,5],[-6,5]],true);
  else{glyph([[-5,-5],[5,5]],false);glyph([[5,-5],[-5,5]],false);}
  ctx.restore();
}

function drawHazardZone(ctx,zone,sx,sy,scale,minLabelY,showLabel){
  const kind=hazardKindById(zone.kindId),radius=zone.radius*scale;
  ctx.save();ctx.beginPath();ctx.arc(sx,sy,radius,0,TAU);ctx.fillStyle=kind.colour+'2e';ctx.fill();
  ctx.strokeStyle=RED_INK;ctx.lineWidth=2.4;ctx.setLineDash([10,7]);ctx.stroke();ctx.setLineDash([]);
  const labelY=sy-radius*0.55;
  if(showLabel!==false)text(ctx,kind.name.toUpperCase(),sx,minLabelY&&labelY<minLabelY?sy+radius*0.62:labelY,fontFor(Math.max(13,17*scale),1,1),RED_INK,'center');
  ctx.restore();
}

function cornerBrackets(ctx,cx,cy,r,inset,stroke,lw){
  ctx.strokeStyle=stroke;ctx.lineWidth=lw;
  for(const[dx,dy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){path(ctx,[[cx+dx*r,cy+dy*(r-inset)],[cx+dx*r,cy+dy*r],[cx+dx*(r-inset),cy+dy*r]],false);ctx.stroke();}
}

function drawCourseLine(ctx,e,camera){
  if(!e.course)return;
  const sp=worldToScreen(camera,e.ship.x,e.ship.y),cp=worldToScreen(camera,e.course.x,e.course.y);
  ctx.save();ctx.strokeStyle=BRASS;ctx.lineWidth=2.4;ctx.setLineDash([9,7]);
  path(ctx,[[sp.x,sp.y],[cp.x,cp.y]],false);ctx.stroke();ctx.setLineDash([]);
  cornerBrackets(ctx,cp.x,cp.y,13,7,INK,2.4);
  text(ctx,e.course.distance+' px · '+e.course.cost+' starlight',cp.x+18,cp.y-14,fontFor(17,1,0),INK,'left');
  ctx.restore();
}

function clipRegion(ctx,r){ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();}

function drawSectorGround(ctx,e,camera,r){
  ctx.save();clipRegion(ctx,r);
  ctx.fillStyle=PARCHMENT;ctx.fillRect(r.x,r.y,r.w,r.h);
  const sectorLabelRects=[];
  for(const sector of e.chart.sectors){
    const tl=worldToScreen(camera,sector.rect.x0,sector.rect.y0),br=worldToScreen(camera,sector.rect.x1,sector.rect.y1);
    if(br.x<r.x||tl.x>r.x+r.w||br.y<r.y||tl.y>r.y+r.h)continue;
    ctx.fillStyle=sector.index%2===0?'rgba(201,151,63,0.05)':'rgba(90,74,56,0.05)';ctx.fillRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);
    ctx.strokeStyle='rgba(90,74,56,0.45)';ctx.lineWidth=1.6;ctx.setLineDash([3,6]);ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.setLineDash([]);
    const label=sector.name.toUpperCase(),lx=Math.max(r.x+10,tl.x+12),ly=Math.max(r.y+24,tl.y+24);
    const rect={x:lx,y:ly-19,w:label.length*11,h:22};
    const overlaps=sectorLabelRects.some(other=>rect.x<other.x+other.w&&rect.x+rect.w>other.x&&rect.y<other.y+other.h&&rect.y+rect.h>other.y);
    if(!overlaps){
      sectorLabelRects.push(rect);
      text(ctx,label,lx,ly,fontFor(19,1,1),'rgba(90,74,56,0.75)','left');
    }
  }
  ctx.strokeStyle='rgba(90,74,56,0.35)';ctx.lineWidth=1.3;
  const drawn=new Set();
  for(const sys of e.chart.systems){
    if(!sys.revealed)continue;
    const from=worldToScreen(camera,sys.x,sys.y);
    for(const nbId of sys.links){
      const key=Math.min(sys.id,nbId)+'-'+Math.max(sys.id,nbId);
      if(drawn.has(key))continue;drawn.add(key);
      const nb=e.chart.systems[nbId];
      if(!nb.revealed)continue;
      const to=worldToScreen(camera,nb.x,nb.y);path(ctx,[[from.x,from.y],[to.x,to.y]],false);ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawStarChart(ctx,e,r){
  const camera=cameraFor(e,r),W=(wx,wy)=>worldToScreen(camera,wx,wy);
  ctx.save();clipRegion(ctx,r);drawSectorGround(ctx,e,camera,r);
  const labelledZones=[];
  for(const z of e.hazards){
    if(!z.revealed)continue;
    const point=W(z.x,z.y);
    if(point.x<r.x-z.radius||point.x>r.x+r.w+z.radius||point.y<r.y-z.radius||point.y>r.y+r.h+z.radius)continue;
    const showLabel=!labelledZones.some(other=>D(other,z)<150);
    if(showLabel)labelledZones.push(z);
    drawHazardZone(ctx,z,point.x,point.y,1,r.y+42,showLabel);
  }
  drawCourseLine(ctx,e,camera);
  if(e.scan&&e.scan.active){const centre=W(e.scan.cx,e.scan.cy);drawScanRing(ctx,centre.x,centre.y,scanRingRadiusAt(e.scan),e.scan.t);}
  const labelled=new Set(e.chart.systems.filter(sys=>sys.revealed).sort((a,b)=>D(a,e.ship)-D(b,e.ship)).slice(0,4).map(sys=>sys.id));
  const planetLabels=[];
  for(const sys of e.chart.systems){
    const point=W(sys.x,sys.y);
    if(point.x<r.x-90||point.x>r.x+r.w+90||point.y<r.y-90||point.y>r.y+r.h+90)continue;
    if(!sys.revealed){disc(ctx,point.x,point.y,3.2,'rgba(90,74,56,0.4)',null,0);continue;}
    const kind=describeWorldKind(sys.kindId),radius=24+(sys.artSeed%19);
    drawEngravedPlanet(ctx,point.x,point.y,radius,kind,sys.artSeed,{charted:sys.charted});
    if(sys.siteId)drawSiteMarker(ctx,point.x+radius*0.82,point.y-radius*0.82,sys.siteId,1);
    if(sys.relicId!==null&&!sys.relicTaken){ctx.save();ctx.translate(point.x,point.y-radius-13);ctx.rotate(Math.PI/4);ctx.fillStyle=BRASS_LIGHT;ctx.fillRect(-5,-5,10,10);ctx.strokeStyle=INK;ctx.lineWidth=1.6;ctx.strokeRect(-5,-5,10,10);ctx.restore();}
    if(e.scan&&e.scan.active&&e.scan.pinged.includes(sys.id))ring(ctx,point.x,point.y,radius*(1+0.12*Math.sin(e.time*9))+7,BRASS,2.2);
    if(labelled.has(sys.id))planetLabels.push({sys,point,radius,kind});
  }
  // Labels draw last so neighbouring discs never cover them.
  // Parchment halo keeps labels legible over discs.
  for(const{sys,point,radius,kind}of planetLabels){
    ctx.strokeStyle=INK_SOFT;ctx.lineWidth=1.4;
    path(ctx,[[point.x+radius*0.7,point.y-radius*0.7],[point.x+radius+16,point.y-radius-8]],false);ctx.stroke();
    ctx.font=fontFor(20,1,1);
    ctx.textAlign='left';
    ctx.strokeStyle='rgba(244,234,210,0.92)';
    ctx.lineJoin='round';
    ctx.lineWidth=5;
    ctx.strokeText(sys.name,point.x+radius+18,point.y-radius-10);
    text(ctx,sys.name,point.x+radius+18,point.y-radius-10,fontFor(20,1,1),INK,'left');
    ctx.font=fontFor(16,0,1);
    ctx.textAlign='left';
    ctx.strokeStyle='rgba(244,234,210,0.92)';
    ctx.lineJoin='round';
    ctx.lineWidth=4;
    ctx.strokeText(kind.label,point.x+radius+18,point.y-radius+10);
    text(ctx,kind.label,point.x+radius+18,point.y-radius+10,fontFor(16,0,1),INK_SOFT,'left');
  }
  const left=e.chart.systems.filter(sys=>!sys.charted&&sys.revealed);
  if(left.length>0&&left.length<=4&&e.counters.charted>=60){
    for(const sys of left){const point=W(sys.x,sys.y);ctx.save();cornerBrackets(ctx,point.x,point.y,52,16,BRASS,3);text(ctx,Math.round(D(sys,e.ship))+' px',point.x,point.y+74,fontFor(19,1,0),INK,'center');ctx.restore();}
  }
  if(e.fragment){
    const target=e.chart.systems[e.fragment.systemId],point=W(target.x,target.y);
    ctx.save();ring(ctx,point.x,point.y,34,RED_INK,2.6);
    text(ctx,'CHART FRAGMENT — '+e.fragment.distance+' px',point.x+40,point.y-26,fontFor(18,1,1),RED_INK,'left');ctx.restore();
  }
  const sp=W(e.ship.x,e.ship.y);
  drawOrreryShip(ctx,sp.x,sp.y,e.ship.heading,1.65,e.ship.plume,e.ship.trail.map(p=>W(p.x,p.y)),e.time);
  const speed=Math.hypot(e.ship.vx,e.ship.vy);
  if(speed>12){
    const vectorLength=Math.min(120,speed*0.55),angle=Math.atan2(e.ship.vy,e.ship.vx),tipX=sp.x+Math.cos(angle)*vectorLength,tipY=sp.y+Math.sin(angle)*vectorLength;
    ctx.save();ctx.strokeStyle=RED_INK;ctx.lineWidth=3;
    path(ctx,[[sp.x,sp.y],[tipX,tipY]],false);ctx.stroke();
    for(const off of[-0.42,0.42]){path(ctx,[[tipX,tipY],[tipX-Math.cos(angle+off)*13,tipY-Math.sin(angle+off)*13]],false);ctx.stroke();}
    ctx.restore();
  }
  const driftText=driftReadoutFor(e.ship).text;
  ctx.font=fontFor(20,1,0);
  ctx.fillStyle='rgba(253,246,224,0.9)';ctx.fillRect(r.x+8,r.y+r.h-36,ctx.measureText(driftText).width+12,28);
  text(ctx,driftText,r.x+14,r.y+r.h-14,fontFor(20,1,0),INK,'left');
  ctx.restore();return camera;
}

export function drawSurveyCloseUp(ctx,e,r){
  ctx.save();clipRegion(ctx,r);
  ctx.fillStyle=PARCHMENT;ctx.fillRect(r.x,r.y,r.w,r.h);
  const sys=e.surveySys||e.lastSurveyed;
  if(!sys){ctx.restore();return;}
  const kind=describeWorldKind(sys.kindId),cx=r.x+r.w*0.4,cy=r.y+r.h*0.52,rad=Math.max(240,Math.min(300,r.h*0.54));
  drawEngravedPlanet(ctx,cx,cy,rad,kind,sys.artSeed,{charted:sys.charted});
  const orbitAngle=e.time*0.22+0.7;
  ctx.save();ctx.setLineDash([4,7]);ellipse(ctx,cx,cy,rad*1.28,rad*0.72,0,'rgba(90,74,56,0.5)',1.6);ctx.setLineDash([]);ctx.restore();
  drawOrreryShip(ctx,cx+Math.cos(orbitAngle)*rad*1.28,cy+Math.sin(orbitAngle)*rad*0.72,orbitAngle+Math.PI/2,2.3,Math.max(0.35,e.ship.plume),[],e.time);
  if(sys.siteId)drawSiteMarker(ctx,cx+rad*0.62,cy-rad*0.62,sys.siteId,1.6);
  ctx.fillStyle='rgba(253,246,224,0.92)';ctx.fillRect(r.x+10,r.y+8,470,66);
  ctx.strokeStyle=BRASS;ctx.lineWidth=2;ctx.strokeRect(r.x+10,r.y+8,470,66);
  text(ctx,sys.name+' — '+kind.label,r.x+20,r.y+38,fontFor(28,1,1),INK,'left');
  text(ctx,kind.note+' · '+sectorName(sys.sector),r.x+20,r.y+64,fontFor(19,0,1),INK_SOFT,'left');
  ctx.restore();
}

export function drawLiveChartInset(ctx,e,x,y,w,h){
  ctx.save();ctx.fillStyle=PARCHMENT;ctx.fillRect(x,y,w,h);ctx.strokeStyle=BRASS;ctx.lineWidth=2.4;ctx.strokeRect(x,y,w,h);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const scale=0.75,cx=x+w/2,cy=y+h/2;
  for(const sys of e.chart.systems){
    const sx=cx+(sys.x-e.ship.x)*scale,sy=cy+(sys.y-e.ship.y)*scale;
    if(sx<x-40||sx>x+w+40||sy<y-40||sy>y+h+40)continue;
    if(!sys.revealed){disc(ctx,sx,sy,2.4,'rgba(90,74,56,0.45)',null,0);continue;}
    drawEngravedPlanet(ctx,sx,sy,Math.max(18,(24+(sys.artSeed%19))*scale),describeWorldKind(sys.kindId),sys.artSeed,{charted:sys.charted});
  }
  drawOrreryShip(ctx,cx,cy,e.ship.heading,1.25,Math.max(0.3,e.ship.plume),[],e.time);
  ctx.restore();text(ctx,'LIVE CHART',x+8,y+20,fontFor(15,1,1),INK,'left');ctx.restore();
}
