// Flight of a wrecked vehicle's parts: a pure function of the time since wrecking and a seed,
// so every client (and every frame, however many sim steps it skipped) shows the same break-up.

/** Position (vehicle-local metres) and Euler rotation (radians) of one part. */
export interface PartPose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

const GRAVITY = 30;
/** Height at which a landed part rests (roughly half a part's thickness). */
const LIE_Y = 0.3;
const QUARTER = Math.PI / 2;

/** Stable seed for one part of one vehicle. */
export function debrisSeed(vehicleIndex: number, partIndex: number): number {
  return (Math.imul(vehicleIndex + 1, 0x9e3779b1) ^ Math.imul(partIndex + 1, 0x85ebca6b)) >>> 0;
}

/** mulberry32: small deterministic generator, numbers in [0, 1). */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Half extents of a part's box (local axes), metres. */
export interface HalfSize {
  x: number;
  y: number;
  z: number;
}

/**
 * Half of the vertical extent of a box turned by rx then rz (rotation order 'YXZ': the yaw does not
 * tilt it), i.e. how high its centre sits when it lies on the ground.
 */
function restingHeight(h: HalfSize, rx: number, rz: number): number {
  return (
    Math.abs(Math.sin(rz) * Math.cos(rx)) * h.x +
    Math.abs(Math.cos(rz) * Math.cos(rx)) * h.y +
    Math.abs(Math.sin(rx)) * h.z
  );
}

/**
 * Pose of a part `t` seconds after the wreck: thrown outwards and up, tumbling, then lying still on
 * one of its faces. Meshes must use rotation order 'YXZ'. Without `half` a part rests at LIE_Y.
 */
export function debrisPose(rest: PartPose, seed: number, t: number, half?: HalfSize): PartPose {
  if (t <= 0) return { ...rest };
  const rnd = random(seed);
  const outwards = Math.hypot(rest.x, rest.z) > 0.2 ? Math.atan2(rest.x, rest.z) : rnd() * 2 * Math.PI;
  const angle = outwards + (rnd() - 0.5) * 1.2;
  const speed = 4 + rnd() * 5;
  const vy = 6 + rnd() * 6;
  const flight = (groundY: number) => (vy + Math.sqrt(vy * vy + 2 * GRAVITY * (rest.y - groundY))) / GRAVITY;
  // Whole quarter turns over the flight, so a landed part lies on a face, not on an edge.
  const roughFlight = flight(Math.min(rest.y, LIE_Y));
  const quarters = () => Math.round(((2 + rnd() * 4) * roughFlight) / QUARTER) * (rnd() < 0.5 ? -1 : 1);
  const turnX = quarters() * QUARTER;
  const turnZ = quarters() * QUARTER;
  const sy = (rnd() - 0.5) * 4;
  const groundY = half ? restingHeight(half, rest.rx + turnX, rest.rz + turnZ) : Math.min(rest.y, LIE_Y);
  const tLand = flight(groundY);

  const tf = Math.min(t, tLand);
  const u = tf / tLand;
  const dist = speed * tf;
  return {
    x: rest.x + Math.sin(angle) * dist,
    y: t >= tLand ? groundY : rest.y + vy * tf - 0.5 * GRAVITY * tf * tf,
    z: rest.z + Math.cos(angle) * dist,
    rx: rest.rx + turnX * u,
    ry: rest.ry + sy * tf,
    rz: rest.rz + turnZ * u,
  };
}
