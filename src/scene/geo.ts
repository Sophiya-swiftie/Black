// Shared globe math: every visual (dots, arcs, nodes) uses this mapping.

import * as THREE from 'three';

export const GLOBE_R = 1;

export function latLonToVec3(lat: number, lon: number, r = GLOBE_R): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  const x = -r * Math.sin(phi) * Math.cos(theta);
  const z = r * Math.sin(phi) * Math.sin(theta);
  const y = r * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

/** Follow a great circle, adding a smooth arc above the surface even on long crossings. */
export function arcCurve(
  a: THREE.Vector3,
  b: THREE.Vector3,
  offset = 0,
): THREE.Curve<THREE.Vector3> {
  const angle = a.angleTo(b);
  const axis = a.clone().cross(b).normalize();
  const height = 0.02 + (0.22 * angle) / Math.PI;
  class RouteArc extends THREE.Curve<THREE.Vector3> {
    constructor(private readonly elevation: number) {
      super();
    }
    override getPoint(t: number, target = new THREE.Vector3()) {
      return target
        .copy(a)
        .applyAxisAngle(axis, angle * t)
        .addScaledVector(axis, offset * Math.sin(Math.PI * t))
        .setLength(
          THREE.MathUtils.lerp(a.length(), b.length(), t) + this.elevation * Math.sin(Math.PI * t),
        );
    }
  }
  return new RouteArc(height);
}
/** Faint graticule line segments every `step` degrees. */
export function graticuleGeometry(step = 15, r = GLOBE_R * 1.001): THREE.BufferGeometry {
  const pts: number[] = [];
  for (let lon = -180; lon < 180; lon += step) {
    for (let lat = -75; lat < 75; lat += 5) {
      const a = latLonToVec3(lat, lon, r);
      const b = latLonToVec3(lat + 5, lon, r);
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  for (let lat = -75; lat <= 75; lat += step) {
    for (let lon = -180; lon < 180; lon += 5) {
      const a = latLonToVec3(lat, lon, r);
      const b = latLonToVec3(lat, lon + 5, r);
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}
