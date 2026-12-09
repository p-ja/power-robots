import { VEHICLE_SIZE, vehicleRect } from '../boards/parking';
import type { BoardData } from '../boards/types';
import { pushOutOfRect } from './collision';
import { type Lane, type LaneGraph, lanePoint } from './lanes';
import type { Vec2 } from './math';
import { nextRandom } from './random';
import { type Actor, type Drive, vehicleOnGround, vehicleShown, type VehicleState } from './vehicles';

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
  /** Give way to a vehicle on the ring this far (along the ring) before the merge point, m. */
  yieldUpstream: 40,
  /** …or standing this close to the merge point, m. */
  yieldNear: 8,
  /** Speed at a give-way line, so a vehicle can always stop there if the way turns out busy, m/s. */
  lineSpeed: 3,
  /** A vehicle comes back on only when nothing is this close to the lane start, m. */
  entryClearance: 15,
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

/** Picks one of `options` with the vehicle's random state. */
function pick<T>(d: Drive, options: T[]): { value: T; d: Drive } {
  const r = nextRandom(d.rng);
  return {
    value: options[Math.floor(r.value * options.length)],
    d: { ...d, rng: r.state },
  };
}

/** Roads that can be left from the ring. */
function exitRoads(lanes: LaneGraph): number[] {
  return lanes.lanes.flatMap((l) => (l.kind === 'split' && l.road !== null ? [l.road] : []));
}

/** Ring arc after `lane` (ignoring a split). */
function ringNext(lanes: LaneGraph, lane: Lane): Lane {
  return lanes.lanes[lane.next.find((n) => lanes.lanes[n].kind === 'ring')!];
}

/**
 * Plans lanes ahead until the route covers `needed` metres (or reaches the board edge). Entering the
 * ring, the vehicle picks the road it will leave by — never the one it came from.
 */
function plan(lanes: LaneGraph, d: Drive, needed: number): Drive {
  if (d.targetRoad === null && lanes.lanes[d.lane].kind === 'ring') {
    // Starting on the ring: any exit will do.
    const r = pick(d, exitRoads(lanes));
    d = { ...r.d, targetRoad: r.value };
  }
  let route = d.route;
  let total = routeAhead(lanes, d);
  while (total < needed) {
    const last = lanes.lanes[route.length ? route[route.length - 1] : d.lane];
    if (last.next.length === 0) break;
    let next = last.next[0];
    if (last.next.length > 1) {
      const split = last.next.find((n) => lanes.lanes[n].kind === 'split');
      const arc = last.next.find((n) => lanes.lanes[n].kind === 'ring');
      next = split !== undefined && lanes.lanes[split].road === d.targetRoad ? split : (arc ?? next);
    }
    const lane = lanes.lanes[next];
    if (lane.kind === 'merge') {
      const options = exitRoads(lanes).filter((r) => r !== lane.road);
      const r = pick(d, options.length ? options : exitRoads(lanes));
      d = { ...r.d, fromRoad: lane.road, targetRoad: r.value };
    }
    route = [...route, next];
    total += lane.length;
  }
  return route === d.route ? d : { ...d, route };
}

/**
 * Whether a vehicle about to take `merge` must give way: another vehicle drives the ring within
 * TRAFFIC.yieldUpstream before the merge point, or anything stands within TRAFFIC.yieldNear of it.
 */
function ringBusy(lanes: LaneGraph, merge: Lane, states: VehicleState[], self: number, time: number): boolean {
  const joined = merge.next[0];
  const node = merge.points[merge.points.length - 1];
  return states.some((o, j) => {
    if (j === self || !vehicleOnGround(o, time)) return false;
    if (Math.hypot(o.pose.position.x - node.x, o.pose.position.z - node.z) <= TRAFFIC.yieldNear) return true;
    if (o.status !== 'intact' || !o.drive) return false;
    let lane = lanes.lanes[o.drive.lane];
    // Leaving the ring onto this very road: it swings across the mouth where the merge starts.
    if (lane.kind === 'split' && lane.road === merge.road) return true;
    if (lane.kind !== 'ring') return false;
    let dist = lane.length - o.drive.s;
    while (dist <= TRAFFIC.yieldUpstream) {
      lane = ringNext(lanes, lane);
      if (lane.id === joined) return true;
      dist += lane.length;
    }
    return false;
  });
}

/**
 * Places where long vehicles swing across both lanes: where a road meets the ring, and U-turns.
 * A vehicle about to enter one stops `stopBack` metres before it while any other driving vehicle (not
 * on the waiting vehicle's own lane) is within `radius` of the place.
 */
interface Zone {
  stopBack: number;
  radius: number;
  /** The point the radius is measured from. */
  at: (lane: Lane) => Vec2;
}
const ZONES: Partial<Record<Lane['kind'], Zone>> = {
  merge: { stopBack: 6, radius: 12, at: (l) => l.points[0] },
  uturn: { stopBack: 12, radius: 14, at: (l) => lanePoint(l, l.length / 2) },
};

function mustWait(
  lanes: LaneGraph,
  lane: Lane,
  zone: Zone,
  ownLane: number,
  states: VehicleState[],
  self: number,
  time: number,
): boolean {
  if (lane.kind === 'merge' && ringBusy(lanes, lane, states, self, time)) return true;
  const p = zone.at(lane);
  return states.some(
    (o, j) =>
      j !== self &&
      o.drive !== null && // parked vehicles next to a U-turn never move into it
      vehicleShown(o, time) &&
      o.drive.lane !== ownLane &&
      Math.hypot(o.pose.position.x - p.x, o.pose.position.z - p.z) <= zone.radius,
  );
}

/** Pose of a vehicle of the given length at its place on the route. */
function poseOn(lanes: LaneGraph, d: Drive, length: number): VehicleState['pose'] {
  // Body follows the line between the axles, so it turns smoothly where lanes meet.
  const axle = 0.3 * length;
  const front = routePoint(lanes, d, axle);
  const rear = routePoint(lanes, d, -axle);
  return {
    position: routePoint(lanes, d, 0),
    rotation: Math.atan2(-(front.x - rear.x), -(front.z - rear.z)),
  };
}

/** A vehicle off the board comes back on at the edge of another road, once that entry is clear. */
function comeBack(
  s: VehicleState,
  i: number,
  states: VehicleState[],
  board: BoardData,
  lanes: LaneGraph,
  actors: Actor[],
  time: number,
): VehicleState {
  const d = s.drive!;
  const entries = lanes.lanes.filter((l) => l.fromEdge);
  const others = entries.filter((l) => l.road !== d.fromRoad);
  const r = pick(d, others.length ? others : entries);
  const start = r.value.points[0];
  const kind = board.vehicles[i].kind;
  const size = VEHICLE_SIZE[kind];
  // The vehicle appears with its whole length on the lane: keep that stretch and some more free.
  const near = (p: Vec2) => Math.hypot(p.x - start.x, p.z - start.z) <= TRAFFIC.entryClearance + size.length;
  const clear =
    actors.every((a) => !near(a.position)) &&
    states.every((o, j) => j === i || !vehicleOnGround(o, time) || !near(o.pose.position));
  if (!clear) return { ...s, drive: r.d };
  const drive: Drive = {
    ...r.d,
    lane: r.value.id,
    s: size.length / 2,
    speed: TRAFFIC.speed[kind],
    prev: null,
    route: [],
    fromRoad: null,
    targetRoad: null,
    away: false,
  };
  return { ...s, drive, pose: poseOn(lanes, drive, size.length) };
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
    if (s.status !== 'intact' || !s.drive) return s;
    if (s.drive.away) return comeBack(s, i, states, board, lanes, actors, time);
    const kind = board.vehicles[i].kind;
    const size = VEHICLE_SIZE[kind];
    const half = size.length / 2;
    let d = plan(lanes, s.drive, half + TRAFFIC.lookahead + size.length);

    // Distance from the front bumper to the first thing in the way.
    const radius = size.width / 2 + TRAFFIC.sideMargin;
    const others = states.flatMap((o, j) =>
      j !== i && vehicleOnGround(o, time) ? [vehicleRect({ ...board.vehicles[j], ...o.pose })] : [],
    );
    const hitAt = (ahead: number): boolean => {
      const p = routePoint(lanes, d, half + ahead);
      return (
        actors.some((a) => Math.hypot(p.x - a.position.x, p.z - a.position.z) < a.radius + radius) ||
        others.some(
          (r) =>
            Math.hypot(p.x - r.center.x, p.z - r.center.z) < radius + r.depth && pushOutOfRect(p, radius, r) !== null,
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

    // Give way: approach a merge or U-turn slowly enough to stop at its line, and stop there while
    // it is busy (see `mustWait`). Past the line the vehicle is committed and goes on.
    let lineLimit = Infinity;
    let toLane = lanes.lanes[d.lane].length - d.s - half;
    for (const id of d.route) {
      if (toLane > TRAFFIC.lookahead) break;
      const lane = lanes.lanes[id];
      const zone = ZONES[lane.kind];
      // Within a metre of the line still counts as before it: a vehicle stopped there may creep over by a hair.
      if (zone && toLane >= zone.stopBack - 1) {
        const toLine = Math.max(0, toLane - zone.stopBack);
        lineLimit = Math.sqrt(TRAFFIC.lineSpeed ** 2 + 2 * TRAFFIC.brake * toLine);
        if (mustWait(lanes, lane, zone, d.lane, states, i, time)) blocked = Math.min(blocked, toLine + TRAFFIC.gap);
        break;
      }
      toLane += lane.length;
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
    target = Math.min(target, lineLimit, Math.sqrt(2 * TRAFFIC.brake * Math.max(0, blocked - TRAFFIC.gap)));
    const speed = target < d.speed ? target : Math.min(target, d.speed + TRAFFIC.accel * dt);

    // Move along the lanes; at the end of a lane out of the board the vehicle leaves it.
    let { lane: laneId, prev, route } = d;
    let at = d.s + speed * dt;
    let moving = speed;
    while (at > lanes.lanes[laneId].length) {
      if (route.length === 0) {
        const end = lanes.lanes[laneId];
        if (end.next.length === 0) {
          return {
            ...s,
            drive: {
              ...d,
              lane: laneId,
              s: end.length,
              speed: 0,
              prev: null,
              route: [],
              away: true,
              fromRoad: end.road,
            },
          };
        }
        at = end.length;
        moving = 0;
        break;
      }
      at -= lanes.lanes[laneId].length;
      prev = laneId;
      laneId = route[0];
      route = route.slice(1);
    }
    d = { ...d, lane: laneId, prev, route, s: at, speed: moving };
    return { ...s, drive: d, pose: poseOn(lanes, d, size.length) };
  });
}
