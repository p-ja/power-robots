import { stallCenter, stallYaw } from './parking';
import type { BoardData, Building, Decoration, ParkingLot } from './types';

// Board 1, transcribed from docs/plansza.jpg (top view, child's drawing).
// Pixel → metres: x = (px − 565) · 0.4, z = (py − 365) · 0.4. Top of the drawing is −z.

const rect = (x: number, z: number) => ({ x, z });
const HALF_PI = Math.PI / 2;

const buildings: Building[] = [
  { center: rect(-93, -101), width: 34, depth: 34, height: 8, roof: 'solar', color: '#ffb3a7' },
  { center: rect(48, -106), width: 27, depth: 32, height: 9, roof: 'plain', color: '#a7d8ff' },
  { center: rect(103, -106), width: 38, depth: 36, height: 7, roof: 'plain', color: '#ffe08a' },
  { center: rect(154, -104), width: 28, depth: 33, height: 10, roof: 'plain', color: '#c5b3ff' },
  { center: rect(150, -26), width: 28, depth: 35, height: 8, roof: 'plain', color: '#9ee6b8' },
  { center: rect(-133, 7), width: 46, depth: 38, height: 6, roof: 'plain', color: '#ffc6e0' },
  { center: rect(-69, 13), width: 38, depth: 38, height: 9, roof: 'plain', color: '#ffd29e' },
  { center: rect(-146, 75), width: 40, depth: 66, height: 7, roof: 'helipad', color: '#b8e0ff' },
  { center: rect(-74, 89), width: 40, depth: 38, height: 8, roof: 'plain', color: '#e3f59a' },
  { center: rect(166, 69), width: 32, depth: 42, height: 10, roof: 'plain', color: '#ffb0b0' },
  // Small buildings at the end of the winding path.
  { center: rect(42, 80), width: 20, depth: 12, height: 4, roof: 'plain', color: '#ffdf9e', small: true },
  { center: rect(43, 94), width: 20, depth: 12, height: 3, roof: 'plain', color: '#b0f0e0', small: true },
  { center: rect(49, 111), width: 20, depth: 12, height: 5, roof: 'plain', color: '#f5b8ff', small: true },
  { center: rect(64, 90), width: 20, depth: 12, height: 4, roof: 'plain', color: '#c0d8ff', small: true },
];

const umbrellaColors = ['#ff5a5a', '#ffb02e', '#3ec7ff', '#7ee05a', '#ff7ad9', '#ffe03a'];
const umbrellas: Decoration[] = [-100, -72, -44, -16, 12, 40, 68, 100].map((z, i) => ({
  kind: 'umbrella',
  position: rect(i % 2 === 0 ? -202 : -196, z),
  rotation: 0,
  color: umbrellaColors[i % umbrellaColors.length],
}));

const car = (x: number, z: number, rotation: number, color: string): Decoration => ({
  kind: 'car',
  position: rect(x, z),
  rotation,
  color,
});

// Roads are 10 m wide: two 5 m lanes, right-hand traffic. Stalls fit one toy car (see parking.ts).
const ROAD_WIDTH = 10;
const STALL = { stallWidth: 3.8, stallDepth: 7.2 };

const parking1: ParkingLot = { center: rect(-160, -70), width: 22, depth: 44, ...STALL };
const parking2: ParkingLot = { center: rect(82, -4), width: 64, depth: 22, ...STALL };

const parked = (lot: ParkingLot, row: 0 | 1, index: number, color: string): Decoration => {
  const p = stallCenter(lot, row, index);
  return car(p.x, p.z, stallYaw(lot), color);
};

const cars: Decoration[] = [
  // Driving west on the road to the right, in the north (right-hand) lane.
  car(68, -52.9, HALF_PI, '#ff4d4d'),
  car(118, -53.4, HALF_PI, '#3d7bff'),
  // On the roundabout, mid-ring, going anticlockwise (seen from above).
  car(-18.6, -72.5, 2.07, '#ffd000'),
  parked(parking1, 0, 1, '#4dd68c'),
  parked(parking1, 1, 5, '#ff8c3d'),
  parked(parking1, 0, 7, '#b06bff'),
  parked(parking2, 0, 2, '#ff4d9a'),
  parked(parking2, 0, 6, '#3dd6ff'),
  parked(parking2, 0, 11, '#ffffff'),
  parked(parking2, 1, 4, '#ffc23d'),
  parked(parking2, 1, 9, '#5a6bff'),
  parked(parking2, 1, 13, '#ff8c3d'),
];

const streetFurniture: Decoration[] = [
  { kind: 'lamp', position: rect(134, 28), rotation: 0 },
  { kind: 'lamp', position: rect(206, 28), rotation: 0 },
  { kind: 'lamp', position: rect(134, 124), rotation: 0 },
  { kind: 'lamp', position: rect(206, 124), rotation: 0 },
  { kind: 'lamp', position: rect(140, 70), rotation: 0 },
  { kind: 'bench', position: rect(145, 44), rotation: 0 },
  { kind: 'bench', position: rect(190, 112), rotation: HALF_PI },
  { kind: 'bin', position: rect(150, 40), rotation: 0 },
  { kind: 'bin', position: rect(186, 104), rotation: 0 },
  { kind: 'box', position: rect(202, 40), rotation: 0, color: '#7a8a99' },
  { kind: 'box', position: rect(202, 47), rotation: 0, color: '#7a8a99' },
];

export const board1: BoardData = {
  id: 'board1',
  bounds: { minX: -214, maxX: 214, minZ: -130, maxZ: 130 },
  areas: [
    // Water reaches far past the board so the sea fades into the fog on the horizon.
    { kind: 'water', polygon: [rect(-900, -700), rect(-214, -700), rect(-214, 700), rect(-900, 700)] },
    { kind: 'beach', polygon: [rect(-214, -130), rect(-188, -130), rect(-188, 130), rect(-214, 130)] },
    { kind: 'plaza', polygon: [rect(128, 22), rect(212, 22), rect(212, 130), rect(128, 130)] },
  ],
  paths: [
    { kind: 'road', width: ROAD_WIDTH, points: [rect(-2, -82), rect(-2, -130)] },
    { kind: 'road', width: ROAD_WIDTH, points: [rect(-4, -6), rect(-11, 130)] },
    { kind: 'road', width: ROAD_WIDTH, points: [rect(34, -50), rect(214, -52)] },
    {
      kind: 'road',
      width: ROAD_WIDTH,
      points: [rect(-39, -40), rect(-94, -38), rect(-118, -50), rect(-132, -60), rect(-152, -64)],
    },
    { kind: 'road', width: ROAD_WIDTH, points: [rect(110, -3), rect(214, -3)] }, // leaves parking 2's aisle through its east side
    {
      kind: 'sidewalk',
      width: 5,
      points: [rect(-156, -92), rect(-158, -108), rect(-178, -106), rect(-194, -86)],
    },
    { kind: 'path', width: 6, points: [rect(66, 7), rect(60, 46), rect(56, 66)] },
  ],
  roundabout: { center: rect(-2, -44), outerRadius: 38, islandRadius: 38 - ROAD_WIDTH },
  yieldMarkings: [
    { position: rect(-2, -82), rotation: 0, width: ROAD_WIDTH },
    { position: rect(-2, -6), rotation: 0, width: ROAD_WIDTH },
    { position: rect(36, -50), rotation: HALF_PI, width: ROAD_WIDTH },
    { position: rect(-40, -42), rotation: HALF_PI, width: ROAD_WIDTH },
  ],
  parkingLots: [parking1, parking2],
  buildings,
  decorations: [...umbrellas, ...cars, ...streetFurniture],
  robotStart: { position: rect(19, 6), yaw: 0 },
  // Phase chosen so that at t = 0 the helicopter is near (−48, −106), where the drawing shows it.
  helicopterRoute: { center: rect(0, -10), radiusX: 170, radiusZ: 100, altitude: 40, period: 30, phase: -1.856 },
};
