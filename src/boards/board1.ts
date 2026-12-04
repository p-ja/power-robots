import type { BoardData, Building, Decoration } from './types';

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

const cars: Decoration[] = [
  // Stopped on the road to the right.
  car(68, -52, HALF_PI, '#ff4d4d'),
  car(118, -52, HALF_PI, '#3d7bff'),
  // On the roundabout.
  car(-17.6, -70.8, 0.5, '#ffd000'),
  // Parking 1.
  car(-166, -87.6, HALF_PI, '#4dd68c'),
  car(-154, -70, HALF_PI, '#ff8c3d'),
  car(-166, -61.2, HALF_PI, '#b06bff'),
  // Parking 2.
  car(62, -17, 0, '#ff4d9a'),
  car(78, -17, 0, '#3dd6ff'),
  car(102, -17, 0, '#ffffff'),
  car(70, 1, 0, '#ffc23d'),
  car(94, 1, 0, '#5a6bff'),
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
    { kind: 'road', width: 14, points: [rect(-2, -82), rect(-2, -130)] },
    { kind: 'road', width: 14, points: [rect(-4, -6), rect(-11, 130)] },
    { kind: 'road', width: 14, points: [rect(34, -50), rect(214, -52)] },
    {
      kind: 'road',
      width: 14,
      points: [rect(-39, -40), rect(-94, -38), rect(-118, -50), rect(-132, -60), rect(-146, -64)],
    },
    { kind: 'road', width: 14, points: [rect(114, 14), rect(214, 14)] },
    {
      kind: 'sidewalk',
      width: 5,
      points: [rect(-156, -92), rect(-158, -108), rect(-178, -106), rect(-194, -86)],
    },
    { kind: 'path', width: 6, points: [rect(66, 10), rect(60, 46), rect(56, 66)] },
  ],
  roundabout: { center: rect(-2, -44), outerRadius: 38, islandRadius: 24 },
  yieldMarkings: [
    { position: rect(-2, -82), rotation: 0, width: 14 },
    { position: rect(-2, -6), rotation: 0, width: 14 },
    { position: rect(36, -50), rotation: HALF_PI, width: 14 },
    { position: rect(-40, -42), rotation: HALF_PI, width: 14 },
  ],
  parkingLots: [
    { center: rect(-160, -70), width: 28, depth: 44, stalls: 10 },
    { center: rect(82, -8), width: 64, depth: 36, stalls: 16 },
  ],
  buildings,
  decorations: [...umbrellas, ...cars, ...streetFurniture],
  robotStart: { position: rect(19, 6), yaw: 0 },
  // Phase chosen so that at t = 0 the helicopter is near (−48, −106), where the drawing shows it.
  helicopterRoute: { center: rect(0, -10), radiusX: 170, radiusZ: 100, altitude: 40, period: 30, phase: -1.856 },
};
