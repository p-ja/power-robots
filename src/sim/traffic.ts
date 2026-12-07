import { VEHICLE_SIZE, vehicleRect } from '../boards/parking';
import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import { type Lane, type LaneGraph, lanePoint } from './lanes';
import type { Vec2 } from './math';
import { type Actor, type Drive, vehicleShown, type VehicleState } from './vehicles';

// Vehicles follow their lanes; the "intelligence" is the speed: each step a vehicle looks along its
// route and slows for what it sees — another vehicle, a wreck, the robot, a slower stretch of road.

export const TRAFFIC = {
  /** Cruising speed, m/s. */
  speed: { car: 10, truck: 8 },
  /** Speeding up, m/s². Braking is not limited: a vehicle never drives into what it can see. */
  accel: 3,
  /** Deceleration used to plan smooth stops, m/s². */
  brake: 5,
  /** How far ahead a vehicle looks, m. */
  lookahead: 40,
  /** Distance kept to whatever is ahead when stopped, m. */
  gap: 3,
  /** Clearance beside the vehicle's sides that must stay free, m. */
  sideMargin: 0.5,
} as const;

/** Point at distance x along a lane, continuing straight past its ends. */
function extendedPoint(lane: Lane, x: number): Vec2 {
  const p = lane.points;
  if (x < 0) return beyond(p[0], p[1], -x);
  if (x > lane.length) return beyond(p[p.length - 1], p[p.length - 2], x - lane.length);
  return lanePoint(lane, x);
}

/** `from` moved d metres further along the line from `other` through `from`. */
function beyond(from: Vec2, other: Vec2, d: number): Vec2 {
  const dx = from.x - other.x;
  const dz = from.z - other.z;
  const k = d / Math.hypot(dx, dz);
  return { x: from.x + dx * k, z: from.z + dz * k };
}

/** Point `offset` metres from the vehicle's centre along its route (negative: behind it). */
function routePoint(lanes: LaneGraph, d: Drive, offset: number): Vec2 {
  let x = d.s + offset;
  let lane = lanes.lanes[d.lane];
  if (x < 0) {
    if (d.prev === null) return extendedPoint(lane, x);
    const prev = lanes.lanes[d.prev];
    return extendedPoint(prev, prev.length + x);
  }
  for (let k = 0; x > lane.length && k < d.route.length; k++) {
    x -= lane.length;
    lane = lanes.lanes[d.route[k]];
  }
  return extendedPoint(lane, x);
}

/** Metres of route ahead of the centre: the rest of this lane plus the planned lanes. */
function routeAhead(lanes: LaneGraph, d: Drive): number {
  return lanes.lanes[d.lane].length - d.s + d.route.reduce((sum, id) => sum + lanes.lanes[id].length, 0);
}

/** Plans lanes ahead until the route covers `needed` metres (or reaches the board edge). */
function plan(lanes: LaneGraph, d: Drive, needed: number): Drive {
  let route = d.route;
  let total = routeAhead(lanes, d);
  while (total < needed) {
    const last = lanes.lanes[route.length ? route[route.length - 1] : d.lane];
    if (last.next.length === 0) break;
    const next = last.next[0];
    route = [...route, next];
    total += lanes.lanes[next].length;
  }
  return route === d.route ? d : { ...d, route };
}

export function stepTraffic(
  states: VehicleState[],
  board: BoardData,
  lanes: LaneGraph,
  actors: Actor[],
  time: number,
  dt: number,
): VehicleState[] {
  // Everyone decides from the same (previous) picture, so the order of vehicles does not matter.
  return states.map((s, i) => {
    if (s.status !== 'intact' || !s.drive || s.drive.away) return s;
    const kind = board.vehicles[i].kind;
    const size = VEHICLE_SIZE[kind];
    const half = size.length / 2;
    let d = plan(lanes, s.drive, half + TRAFFIC.lookahead + size.length);

    // Distance from the front bumper to the first thing in the way.
    const radius = size.width / 2 + TRAFFIC.sideMargin;
    const others = states.flatMap((o, j) =>
      j !== i && vehicleShown(o, time) ? [vehicleRect({ ...board.vehicles[j], ...o.pose })] : [],
    );
    const hitAt = (ahead: number): boolean => {
      const p = routePoint(lanes, d, half + ahead);
      return (
        actors.some((a) => Math.hypot(p.x - a.position.x, p.z - a.position.z) < a.radius + radius) ||
        others.some(
          (r) =>
            Math.hypot(p.x - r.center.x, p.z - r.center.z) < radius + r.depth &&
            pushOutOfRect(p, radius, r) !== null,
        )
      );
    };
    let blocked = Infinity;
    for (let ahead = 0; ahead <= TRAFFIC.lookahead; ahead++) {
      if (!hitAt(ahead)) continue;
      // Narrow the last metre down so braking is smooth rather than in 1 m steps.
      let lo = Math.max(0, ahead - 1);
      let hi = ahead;
      if (ahead > 0) {
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          if (hitAt(mid)) hi = mid;
          else lo = mid;
        }
      }
      blocked = hi;
      break;
    }

    // Fastest speed from which every limit ahead can still be met by braking at TRAFFIC.brake.
    const lane = lanes.lanes[d.lane];
    let target = Math.min(TRAFFIC.speed[kind], lane.speedLimit);
    let toStart = lane.length - d.s - half;
    for (const id of d.route) {
      const l = lanes.lanes[id];
      if (toStart > TRAFFIC.lookahead) break;
      if (l.speedLimit < target) {
        target = Math.min(target, Math.sqrt(l.speedLimit ** 2 + 2 * TRAFFIC.brake * Math.max(0, toStart)));
      }
      toStart += l.length;
    }
    target = Math.min(target, Math.sqrt(2 * TRAFFIC.brake * Math.max(0, blocked - TRAFFIC.gap)));
    const speed = target < d.speed ? target : Math.min(target, d.speed + TRAFFIC.accel * dt);

    // Move along the lanes.
    let { lane: laneId, prev, route } = d;
    let at = d.s + speed * dt;
    let moving = speed;
    while (at > lanes.lanes[laneId].length) {
      if (route.length === 0) {
        at = lanes.lanes[laneId].length;
        moving = 0;
        break;
      }
      at -= lanes.lanes[laneId].length;
      prev = laneId;
      laneId = route[0];
      route = route.slice(1);
    }
    d = { ...d, lane: laneId, prev, route, s: at, speed: moving };

    // Body follows the line between the axles, so it turns smoothly where lanes meet.
    const axle = 0.3 * size.length;
    const front = routePoint(lanes, d, axle);
    const rear = routePoint(lanes, d, -axle);
    const rotation = Math.atan2(-(front.x - rear.x), -(front.z - rear.z));
    return { ...s, drive: d, pose: { position: routePoint(lanes, d, 0), rotation } };
  });
}
