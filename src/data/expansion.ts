import type { SimNode, SimEdge, RegionCode } from '../core/types';
// Synthetic regional loops. Each row adds two independently selectable links.
const loops: [string, string, RegionCode, number, number, string, string, number, number][] = [
  ['seattle', 'Seattle', 'NAM', 47.6, -122.3, 'losangeles', 'vancouver', 28, 7],
  ['vancouver', 'Vancouver', 'NAM', 49.3, -123.1, 'chicago', 'tokyo', 44, 111],
  ['chicago', 'Chicago', 'NAM', 41.9, -87.6, 'newyork', 'mexico', 24, 50],
  ['mexico', 'Mexico City', 'NAM', 19.4, -99.1, 'losangeles', 'bogota', 40, 65],
  ['bogota', 'Bogotá', 'SAM', 4.7, -74.1, 'fortaleza', 'lima', 49, 27],
  ['lima', 'Lima', 'SAM', -12, -77, 'santiago', 'saopaulo', 35, 58],
  ['santiago', 'Santiago', 'SAM', -33.5, -70.7, 'saopaulo', 'sydney', 36, 176],
  ['lisbon', 'Lisbon', 'EUR', 38.7, -9.1, 'fortaleza', 'casablanca', 88, 15],
  ['casablanca', 'Casablanca', 'AFR', 33.6, -7.6, 'lagos', 'marseille', 47, 24],
  ['nairobi', 'Nairobi', 'AFR', -1.3, 36.8, 'johannesburg', 'cairo', 45, 58],
  ['capetown', 'Cape Town', 'AFR', -33.9, 18.4, 'johannesburg', 'lagos', 22, 71],
  ['muscat', 'Muscat', 'MEA', 23.6, 58.4, 'nairobi', 'mumbai', 59, 24],
  ['delhi', 'New Delhi', 'SAS', 28.6, 77.2, 'mumbai', 'kolkata', 20, 19],
  ['kolkata', 'Kolkata', 'SAS', 22.6, 88.4, 'chennai', 'bangkok', 24, 42],
  ['chennai', 'Chennai', 'SAS', 13.1, 80.3, 'mumbai', 'singapore', 18, 49],
  ['bangkok', 'Bangkok', 'SEA', 13.8, 100.5, 'singapore', 'hongkong', 21, 36],
  ['perth', 'Perth', 'OCE', -32, 115.9, 'singapore', 'sydney', 65, 52],
  ['auckland', 'Auckland', 'OCE', -36.9, 174.8, 'sydney', 'losangeles', 31, 154],
];
export const extraNodes: SimNode[] = loops.map(([id, label, region, lat, lon], i) => ({
  id,
  label,
  region,
  lat,
  lon,
  kind: 'hub',
  capacity: 65 + (i % 5) * 10,
  demand: 20 + (i % 7) * 3,
  note: 'Regional traffic aggregation and backup transit.',
}));
const sea = new Set([
  'vancouver-tokyo',
  'bogota-fortaleza',
  'santiago-sydney',
  'lisbon-fortaleza',
  'lisbon-casablanca',
  'casablanca-marseille',
  'capetown-lagos',
  'muscat-nairobi',
  'muscat-mumbai',
  'kolkata-bangkok',
  'chennai-singapore',
  'perth-singapore',
  'auckland-sydney',
  'auckland-losangeles',
]);
export function extraLinks(nodes: SimNode[]): SimEdge[] {
  return loops.flatMap(([from, name, , , , a, b, msA, msB], i) =>
    [a, b].map((to, j) => {
      const remote = nodes.find((n) => n.id === to)!;
      const capacity = 50 + ((i * 2 + j) % 6) * 10;
      const label =
        name + ' ↔ ' + remote.label.split(' · ')[0].replace(/ (Landing|Hub|Exchange)$/, '');
      return {
        id: 'regional-' + from + '-' + to,
        label,
        from,
        to,
        kind: sea.has(from + '-' + to) ? ('submarine' as const) : ('terrestrial' as const),
        capacity,
        demand: Math.round(capacity * (0.32 + ((i * 7 + j * 5) % 38) / 100)),
        latencyMs: j ? msB : msA,
        corridor: label,
        note: 'Synthetic regional transit path.',
      };
    }),
  );
}
