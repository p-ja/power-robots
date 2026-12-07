import type { BoardData } from '../boards/types';
import type { Vec2 } from './math';

// The lane network vehicles drive on, derived from the board's roads and roundabout, so a new
// board gets traffic without extra data. Right-hand traffic: a lane sits a quarter of the road
// width to the right of the road's axis.

export type LaneKind = 'road' | 'ring' | 'merge' | 'split' | 'uturn';

export interface Lane {
  /** Index in LaneGraph.lanes. */
  id: number;
  kind: LaneKind;
  /** Polyline in the travel direction. */
  points: Vec2[];
  /** Cumulative length at each point (cum[0] = 0). */
  cum: number[];
  length: number;
  /** Lanes that continue from the end; [] = the lane leaves the board there. */
  next: number[];
  /** Index into board.paths (merge: the road it comes from, split: the road it goes to); ring: null. */
  road: number | null;
  /** Starts at the board edge: vehicles come onto the board here. */
  fromEdge: boolean;
  /** m/s; Infinity on roads (the vehicle's own speed applies). */
  speedLimit: number;
}

export interface LaneGraph {
  lanes: Lane[];
}

export const LANE_SPEED = { ring: 6, merge: 6, split: 6, uturn: 3 } as const;

/** Arc length (m) between where a road meets the ring and where its merge/split joins the ring lane. */
const RING_JOIN = 8;
/** Spacing of points on curves (m). */
const CURVE_STEP = 2;

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
const len = (a: Vec2) => Math.hypot(a.x, a.z);
const unit = (a: Vec2): Vec2 => {
  const l = len(a);
  return { x: a.x / l, z: a.z / l };
};
/** Right of travel direction f (yaw convention: yaw 0 faces −z). */
const right = (f: Vec2): Vec2 => ({ x: -f.z, z: f.x });

/** Polyline moved sideways by d (to the right of travel), mitred at the corners. */
function offset(points: Vec2[], d: number): Vec2[] {
  const n = points.length;
  return points.map((p, i) => {
    const before = i > 0 ? right(unit(sub(p, points[i - 1]))) : null;
    const after = i < n - 1 ? right(unit(sub(points[i + 1], p))) : null;
    const a = before ?? after!;
    const b = after ?? before!;
    const m = unit({ x: a.x + b.x, z: a.z + b.z });
    const k = d / (m.x * a.x + m.z * a.z);
    return { x: p.x + m.x * k, z: p.z + m.z * k };
  });
}

interface Draft {
  kind: LaneKind;
  points: Vec2[];
  road: number | null;
  fromEdge: boolean;
  next: Draft[];
}

function finish(drafts: Draft[]): LaneGraph {
  const ids = new Map(drafts.map((d, i) => [d, i]));
  const lanes = drafts.map((d, id): Lane => {
    const cum = [0];
    for (let i = 1; i < d.points.length; i++) cum.push(cum[i - 1] + len(sub(d.points[i], d.points[i - 1])));
    return {
      id,
      kind: d.kind,
      points: d.points,
      cum,
      length: cum[cum.length - 1],
      next: d.next.map((n) => ids.get(n)!),
      road: d.road,
      fromEdge: d.fromEdge,
      speedLimit: d.kind === 'road' ? Infinity : LANE_SPEED[d.kind],
    };
  });
  return { lanes };
}

export function buildLanes(board: BoardData): LaneGraph {
  const drafts: Draft[] = [];
  const add = (d: Omit<Draft, 'next'>): Draft => {
    const draft = { ...d, next: [] };
    drafts.push(draft);
    return draft;
  };
  const { bounds: b, roundabout } = board;
  const c = roundabout.center;
  const ringR = (roundabout.outerRadius + roundabout.islandRadius) / 2;
  const angle = (p: Vec2) => Math.atan2(p.z - c.z, p.x - c.x);
  const onRing = (theta: number): Vec2 => ({ x: c.x + ringR * Math.cos(theta), z: c.z + ringR * Math.sin(theta) });
  const atEdge = (p: Vec2) =>
    Math.min(Math.abs(p.x - b.minX), Math.abs(p.x - b.maxX), Math.abs(p.z - b.minZ), Math.abs(p.z - b.maxZ)) <= 1;
  const atRing = (p: Vec2) => Math.abs(len(sub(p, c)) - roundabout.outerRadius) <= 3;

  // Ring nodes: travel runs towards decreasing angle (anticlockwise on the drawing).
  interface Node {
    theta: number;
    merge?: Draft;
    split?: Draft;
  }
  const nodes: Node[] = [];

  board.paths.forEach((path, road) => {
    if (path.kind !== 'road') return;
    const d = path.width / 4;
    const along = add({ kind: 'road', points: offset(path.points, d), road, fromEdge: false });
    const back = add({ kind: 'road', points: offset([...path.points].reverse(), d), road, fromEdge: false });
    // Each end: `inbound` ends there, `outbound` starts there.
    const ends: [Vec2, Vec2, Draft, Draft][] = [
      [path.points[path.points.length - 1], path.points[path.points.length - 2], along, back],
      [path.points[0], path.points[1], back, along],
    ];
    for (const [tip, prior, inbound, outbound] of ends) {
      if (atEdge(tip)) {
        outbound.fromEdge = true;
      } else if (atRing(tip)) {
        const inEnd = inbound.points[inbound.points.length - 1];
        const outStart = outbound.points[0];
        const merge = add({ kind: 'merge', points: [inEnd, onRing(angle(inEnd) - RING_JOIN / ringR)], road, fromEdge: false });
        const split = add({ kind: 'split', points: [onRing(angle(outStart) + RING_JOIN / ringR), outStart], road, fromEdge: false });
        inbound.next.push(merge);
        split.next.push(outbound);
        nodes.push({ theta: angle(merge.points[1]), merge }, { theta: angle(split.points[0]), split });
      } else {
        // Dead end: half a circle around the road's end, from one lane over to the other.
        const f = unit(sub(tip, prior));
        const r = right(f);
        const points: Vec2[] = [];
        const steps = 8;
        for (let i = 0; i <= steps; i++) {
          const phi = (Math.PI * i) / steps;
          points.push({
            x: tip.x + d * (Math.cos(phi) * r.x + Math.sin(phi) * f.x),
            z: tip.z + d * (Math.cos(phi) * r.z + Math.sin(phi) * f.z),
          });
        }
        // Snap the ends onto the lanes (mitred offsets may differ by rounding only).
        points[0] = inbound.points[inbound.points.length - 1];
        points[steps] = outbound.points[0];
        const uturn = add({ kind: 'uturn', points, road, fromEdge: false });
        inbound.next.push(uturn);
        uturn.next.push(outbound);
      }
    }
  });

  // Ring arcs from each node to the next one in the travel direction.
  const arcPoints = (from: number, to: number): Vec2[] => {
    let sweep = from - to;
    while (sweep <= 0) sweep += 2 * Math.PI;
    const n = Math.max(1, Math.ceil((sweep * ringR) / CURVE_STEP));
    return Array.from({ length: n + 1 }, (_, i) => onRing(from - (sweep * i) / n));
  };
  if (nodes.length === 0) {
    const loop = add({ kind: 'ring', points: arcPoints(0, 0), road: null, fromEdge: false });
    loop.next.push(loop);
  } else {
    nodes.sort((p, q) => q.theta - p.theta);
    const arcs = nodes.map((node, i) => {
      const to = nodes[(i + 1) % nodes.length];
      return add({ kind: 'ring', points: arcPoints(node.theta, to.theta), road: null, fromEdge: false });
    });
    nodes.forEach((node, i) => {
      const arc = arcs[i];
      const nextNode = nodes[(i + 1) % nodes.length];
      // Snap arc ends onto the merge/split points so continuations join exactly.
      if (node.merge) arc.points[0] = node.merge.points[1];
      if (node.split) arc.points[0] = node.split.points[0];
      if (nextNode.merge) arc.points[arc.points.length - 1] = nextNode.merge.points[1];
      if (nextNode.split) arc.points[arc.points.length - 1] = nextNode.split.points[0];
      arc.next.push(arcs[(i + 1) % arcs.length]);
      if (nextNode.split) arc.next.push(nextNode.split);
      if (node.merge) node.merge.next.push(arc);
    });
  }
  return finish(drafts);
}

/** Segment index and fraction for distance s along the lane (s clamped to the lane). */
function segmentAt(lane: Lane, s: number): { i: number; t: number } {
  const x = Math.max(0, Math.min(lane.length, s));
  let i = 0;
  while (i < lane.cum.length - 2 && lane.cum[i + 1] < x) i++;
  const segLen = lane.cum[i + 1] - lane.cum[i];
  return { i, t: segLen > 0 ? (x - lane.cum[i]) / segLen : 0 };
}

export function lanePoint(lane: Lane, s: number): Vec2 {
  const { i, t } = segmentAt(lane, s);
  const a = lane.points[i];
  const b = lane.points[i + 1];
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function laneDirection(lane: Lane, s: number): Vec2 {
  const { i } = segmentAt(lane, s);
  return unit(sub(lane.points[i + 1], lane.points[i]));
}

/** The lane passing within 0.5 m of `position`, heading within 0.2 rad of `rotation`; null if none. */
export function locate(graph: LaneGraph, position: Vec2, rotation: number): { lane: number; s: number } | null {
  const fwd = { x: -Math.sin(rotation), z: -Math.cos(rotation) };
  let best: { lane: number; s: number; d: number } | null = null;
  for (const lane of graph.lanes) {
    for (let i = 0; i < lane.points.length - 1; i++) {
      const a = lane.points[i];
      const seg = sub(lane.points[i + 1], a);
      const segLen = len(seg);
      if (segLen === 0) continue;
      const dir = { x: seg.x / segLen, z: seg.z / segLen };
      if (dir.x * fwd.x + dir.z * fwd.z < Math.cos(0.2)) continue;
      const t = Math.max(0, Math.min(segLen, (position.x - a.x) * dir.x + (position.z - a.z) * dir.z));
      const d = Math.hypot(position.x - a.x - dir.x * t, position.z - a.z - dir.z * t);
      if (d <= 0.5 && (!best || d < best.d)) best = { lane: lane.id, s: lane.cum[i] + t, d };
    }
  }
  return best && { lane: best.lane, s: best.s };
}
