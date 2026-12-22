import { it, expect } from 'vitest';
import { NODES, EDGES, nodeById } from '../../src/data/topology';
import { latLonToVec3, arcCurve } from '../../src/scene/geo';
it('draws every route above the globe and connects both endpoints', () => {
  expect(NODES).toHaveLength(44);
  expect(EDGES).toHaveLength(90);
  for (const e of EDGES) {
    const [a, b] = [e.from, e.to].map((id) => {
      const n = nodeById(id)!;
      return latLonToVec3(n.lat, n.lon, 1.004);
    });
    const curve = arcCurve(a, b);
    expect(curve.getPoint(0).distanceTo(a)).toBeLessThan(1e-6);
    expect(curve.getPoint(1).distanceTo(b)).toBeLessThan(1e-6);
    expect(curve.getPoints(64).every((p) => p.length() > 1)).toBe(true);
  }
});
