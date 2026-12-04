// The orrery-ship: thrust spends starlight, drift is free, braking is cheap; speed is km/s on the HUD.
import { BOOST_ACCEL_X, BOOST_BURN_X, BRAKE_BURN, BRAKE_DECEL, CHART_HEIGHT, CHART_WIDTH, LOW_SPEED_DRAG, SHIP_ACCEL, SHIP_MAX_SPEED, STARTING_STARLIGHT, THRUST_BURN } from './config.js';

export function createShip(x,y){
  return{x,y,vx:0,vy:0,heading:-Math.PI/2,starlight:STARTING_STARLIGHT,hull:100,thrusting:false,braking:false,boosting:false,plume:0,drift:0,trail:[]};
}
export function shipSpeed(s){return Math.hypot(s.vx,s.vy);}
export function burnStarlight(s,amount){
  const spent=Math.min(s.starlight,Math.max(0,amount));
  s.starlight-=spent;
  return spent;
}
export function applyThrust(s,dirX,dirY,dt,options){
  const boosting=Boolean(options&&options.boost),burnFactor=options&&options.burnFactor?options.burnFactor:1;
  const length=Math.hypot(dirX,dirY);
  s.boosting=boosting&&length>0;
  if(length===0||s.starlight<=0){s.thrusting=false;s.plume=Math.max(0,s.plume-dt*3);return 0;}
  const burned=burnStarlight(s,THRUST_BURN*burnFactor*(boosting?BOOST_BURN_X:1)*dt);
  const accel=SHIP_ACCEL*(boosting?BOOST_ACCEL_X:1);
  s.vx+=(dirX/length)*accel*dt;s.vy+=(dirY/length)*accel*dt;
  const speed=shipSpeed(s);
  if(speed>SHIP_MAX_SPEED){s.vx=(s.vx/speed)*SHIP_MAX_SPEED;s.vy=(s.vy/speed)*SHIP_MAX_SPEED;}
  s.thrusting=true;s.plume=Math.min(1,s.plume+dt*6);
  return burned;
}
export function brakeToHold(s,dt){
  const speed=shipSpeed(s);
  s.braking=speed>0&&s.starlight>0;
  if(speed===0||s.starlight<=0)return 0;
  const burned=burnStarlight(s,BRAKE_BURN*dt),drop=BRAKE_DECEL*dt;
  if(drop>=speed){s.vx=0;s.vy=0;}
  else{s.vx-=(s.vx/speed)*drop;s.vy-=(s.vy/speed)*drop;}
  s.plume=Math.min(0.55,s.plume+dt*3);
  return burned;
}
export function driftShip(s,dt){
  const speed=shipSpeed(s);
  if(speed>0&&speed<LOW_SPEED_DRAG){
    const drag=Math.max(0,1-dt*0.9);
    s.vx*=drag;s.vy*=drag;
    if(shipSpeed(s)<1.5){s.vx=0;s.vy=0;}
  }
  s.x+=s.vx*dt;s.y+=s.vy*dt;
  if(s.x<24||s.x>CHART_WIDTH-24){s.x=Math.max(24,Math.min(CHART_WIDTH-24,s.x));s.vx=0;}
  if(s.y<24||s.y>CHART_HEIGHT-24){s.y=Math.max(24,Math.min(CHART_HEIGHT-24,s.y));s.vy=0;}
  const moved=shipSpeed(s)*dt;
  s.drift+=moved;
  if(speed>4){s.heading=Math.atan2(s.vy,s.vx);s.trail.push({x:s.x,y:s.y});if(s.trail.length>26)s.trail.shift();}
  else if(s.trail.length>0)s.trail.shift();
  if(!s.thrusting&&!s.braking)s.plume=Math.max(0,s.plume-dt*2.4);
  return moved;
}
const DRIFT_ARROWS=['→','↘','↓','↙','←','↖','↑','↗'];
export function driftReadoutFor(s){
  const speed=shipSpeed(s);
  const arrow=speed>4?DRIFT_ARROWS[(Math.round(((Math.atan2(s.vy,s.vx)+Math.PI)/(Math.PI*2))*8)+4)%8]:'·';
  return{text:'DRIFT '+Math.round(speed)+' km/s '+arrow+' · BRAKE −'+BRAKE_BURN+'/s'};
}
export function steerToward(s,targetX,targetY,dt,options){
  const dx=targetX-s.x,dy=targetY-s.y,dist=Math.hypot(dx,dy);
  const arrive=options&&options.arrive?options.arrive:46;
  if(dist<=arrive){brakeToHold(s,dt);return{arrived:shipSpeed(s)<26,distance:dist};}
  const want=Math.min(SHIP_MAX_SPEED,dist*0.85);
  const ex=(dx/dist)*want-s.vx,ey=(dy/dist)*want-s.vy,error=Math.hypot(ex,ey);
  if(error>14)applyThrust(s,ex/error,ey/error,dt,options);
  else{s.thrusting=false;s.plume=Math.max(0,s.plume-dt*3);}
  return{arrived:false,distance:dist};
}
