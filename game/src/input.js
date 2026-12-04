// Keyboard and mouse: held keys, edge presses, aim and plot clicks; DOM-free until createInput.
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export function createInput(canvas){
  const input={held:new Set(),pressed:new Set(),mouse:{x:CANVAS_WIDTH/2,y:CANVAS_HEIGHT/2},clicks:[]};
  const prevent=new Set(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
  window.addEventListener('keydown',event=>{
    if(prevent.has(event.code))event.preventDefault();
    if(!event.repeat)input.pressed.add(event.code);
    input.held.add(event.code);
  });
  window.addEventListener('keyup',event=>{input.held.delete(event.code);});
  window.addEventListener('blur',()=>{input.held.clear();});
  const toPoint=event=>{
    const rect=canvas.getBoundingClientRect();
    return{x:((event.clientX-rect.left)/rect.width)*CANVAS_WIDTH,y:((event.clientY-rect.top)/rect.height)*CANVAS_HEIGHT};
  };
  canvas.addEventListener('mousemove',event=>{const point=toPoint(event);input.mouse.x=point.x;input.mouse.y=point.y;});
  canvas.addEventListener('mousedown',event=>{
    const point=toPoint(event);
    input.mouse.x=point.x;input.mouse.y=point.y;input.clicks.push(point);
  });
  return input;
}
export function readThrustKeys(input){
  const held=input.held;
  return{x:(held.has('KeyD')||held.has('ArrowRight')?1:0)-(held.has('KeyA')||held.has('ArrowLeft')?1:0),y:(held.has('KeyS')||held.has('ArrowDown')?1:0)-(held.has('KeyW')||held.has('ArrowUp')?1:0)};
}
export function isHeld(input,code){return input.held.has(code);}
export function consumePressed(input,code){
  if(!input.pressed.has(code))return false;
  input.pressed.delete(code);
  return true;
}
export function clearPressed(input){input.pressed.clear();}
export function aimPointFromMouse(input,camera){
  return{worldX:camera.x+(input.mouse.x-camera.viewX-camera.viewW/2),worldY:camera.y+(input.mouse.y-camera.viewY-camera.viewH/2)};
}
export function consumePlotClick(input){return input.clicks.length===0?null:input.clicks.shift();}
export function clearClicks(input){input.clicks.length=0;}
