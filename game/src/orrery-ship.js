// The orrery-ship: Newtonian thrust-and-drift on the chart. Thrust burns
// starlight, drift is free, braking is active and costs starlight too, so
// overshoot is recoverable but never free. Speed is capped so chart
// crossings take seconds and the plume always has something to say.
import {
  BOOST_ACCEL_MULTIPLIER,
  BOOST_BURN_MULTIPLIER,
  BRAKE_DECELERATION,
  BRAKE_STARLIGHT_PER_SECOND,
  CHART_HEIGHT,
  CHART_WIDTH,
  HULL_MAX,
  LOW_SPEED_DRAG_THRESHOLD,
  SHIP_ACCELERATION,
  SHIP_MAX_SPEED,
  STARTING_STARLIGHT,
  THRUST_STARLIGHT_PER_SECOND,
} from './config.js';

export function createShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    starlight: STARTING_STARLIGHT,
    hull: HULL_MAX,
    plume: 0,
    thrusting: false,
    boosting: false,
    braking: false,
    trail: [],
    driftDistance: 0,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function burnStarlight(ship, amount) {
  const spent = Math.min(ship.starlight, Math.max(0, amount));
  ship.starlight -= spent;
  return spent;
}

export function applyThrust(ship, dirX, dirY, dt, options) {
  const boosting = Boolean(options && options.boost);
  const burnFactor = options && options.burnFactor ? options.burnFactor : 1;
  const length = Math.hypot(dirX, dirY);
  ship.boosting = boosting && length > 0;
  if (length === 0 || ship.starlight <= 0) {
    ship.thrusting = false;
    ship.plume = Math.max(0, ship.plume - dt * 3);
    return 0;
  }
  const burnRate = THRUST_STARLIGHT_PER_SECOND * burnFactor * (boosting ? BOOST_BURN_MULTIPLIER : 1);
  const burned = burnStarlight(ship, burnRate * dt);
  const accel = SHIP_ACCELERATION * (boosting ? BOOST_ACCEL_MULTIPLIER : 1);
  ship.vx += (dirX / length) * accel * dt;
  ship.vy += (dirY / length) * accel * dt;
  const speed = shipSpeed(ship);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.thrusting = true;
  ship.plume = Math.min(1, ship.plume + dt * 6);
  return burned;
}

export function brakeToHold(ship, dt) {
  const speed = shipSpeed(ship);
  ship.braking = speed > 0 && ship.starlight > 0;
  if (speed === 0 || ship.starlight <= 0) return 0;
  const burned = burnStarlight(ship, BRAKE_STARLIGHT_PER_SECOND * dt);
  const drop = BRAKE_DECELERATION * dt;
  if (drop >= speed) {
    ship.vx = 0;
    ship.vy = 0;
  } else {
    ship.vx -= (ship.vx / speed) * drop;
    ship.vy -= (ship.vy / speed) * drop;
  }
  ship.plume = Math.min(0.55, ship.plume + dt * 3);
  return burned;
}

export function driftShip(ship, dt) {
  const speed = shipSpeed(ship);
  if (speed > 0 && speed < LOW_SPEED_DRAG_THRESHOLD) {
    const drag = Math.max(0, 1 - dt * 0.9);
    ship.vx *= drag;
    ship.vy *= drag;
    if (shipSpeed(ship) < 1.5) {
      ship.vx = 0;
      ship.vy = 0;
    }
  }
  const movedX = ship.vx * dt;
  const movedY = ship.vy * dt;
  ship.x += movedX;
  ship.y += movedY;
  if (ship.x < 24) {
    ship.x = 24;
    ship.vx = 0;
  }
  if (ship.x > CHART_WIDTH - 24) {
    ship.x = CHART_WIDTH - 24;
    ship.vx = 0;
  }
  if (ship.y < 24) {
    ship.y = 24;
    ship.vy = 0;
  }
  if (ship.y > CHART_HEIGHT - 24) {
    ship.y = CHART_HEIGHT - 24;
    ship.vy = 0;
  }
  const moved = Math.hypot(movedX, movedY);
  ship.driftDistance += moved;
  if (speed > 4) {
    ship.heading = Math.atan2(ship.vy, ship.vx);
    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > 26) ship.trail.shift();
  } else if (ship.trail.length > 0) {
    ship.trail.shift();
  }
  if (!ship.thrusting && !ship.braking) {
    ship.plume = Math.max(0, ship.plume - dt * 2.4);
  }
  return moved;
}

export function driftReadoutFor(ship) {
  const speed = shipSpeed(ship);
  const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  let arrow = '·';
  if (speed > 4) {
    const octant = Math.round(((Math.atan2(ship.vy, ship.vx) + Math.PI) / (Math.PI * 2)) * 8) % 8;
    arrow = arrows[(octant + 4) % 8];
  }
  return {
    speedKms: Math.round(speed),
    arrow,
    text: 'DRIFT ' + Math.round(speed) + ' km/s ' + arrow + ' · BRAKE −' + BRAKE_STARLIGHT_PER_SECOND + '/s',
  };
}

export function steerToward(ship, targetX, targetY, dt, options) {
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy);
  const arriveRadius = options && options.arriveRadius ? options.arriveRadius : 46;
  if (dist <= arriveRadius) {
    brakeToHold(ship, dt);
    return { arrived: shipSpeed(ship) < 26, distance: dist };
  }
  const desiredSpeed = Math.min(SHIP_MAX_SPEED, dist * 0.85);
  const desiredVx = (dx / dist) * desiredSpeed;
  const desiredVy = (dy / dist) * desiredSpeed;
  const errorX = desiredVx - ship.vx;
  const errorY = desiredVy - ship.vy;
  const error = Math.hypot(errorX, errorY);
  if (error > 14) {
    applyThrust(ship, errorX / error, errorY / error, dt, options);
  } else {
    ship.thrusting = false;
    ship.plume = Math.max(0, ship.plume - dt * 3);
  }
  return { arrived: false, distance: dist };
}
