import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);

/**
 * A tube with variable radius along a Catmull-Rom curve, rebuilt in place (no
 * per-frame allocation). Exposes an `aS` attribute: arc length from the start, used
 * to clip the neck base to the zero window.
 */
export class TaperedTube {
  readonly geometry = new THREE.BufferGeometry();
  private curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  private centers: THREE.Vector3[];
  private position: THREE.BufferAttribute;
  private normal: THREE.BufferAttribute;
  private arc: THREE.BufferAttribute;
  private T = new THREE.Vector3();
  private N = new THREE.Vector3();
  private B = new THREE.Vector3();
  private n = new THREE.Vector3();

  constructor(
    readonly segments: number,
    readonly radial: number,
    public radiusAt: (t: number) => number,
    colorAt?: (t: number) => THREE.Color,
  ) {
    const rings = segments + 1;
    const verts = rings * (radial + 1);
    this.centers = Array.from({ length: rings }, () => new THREE.Vector3());
    this.position = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
    this.normal = new THREE.BufferAttribute(new Float32Array(verts * 3), 3);
    this.arc = new THREE.BufferAttribute(new Float32Array(verts), 1);
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.normal.setUsage(THREE.DynamicDrawUsage);
    this.arc.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', this.normal);
    this.geometry.setAttribute('aS', this.arc);
    const index: number[] = [];
    for (let j = 0; j < segments; j++) {
      for (let k = 0; k < radial; k++) {
        const a = j * (radial + 1) + k;
        const b = (j + 1) * (radial + 1) + k;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    this.geometry.setIndex(index);
    if (colorAt) {
      const col = new Float32Array(verts * 3);
      for (let j = 0; j < rings; j++) {
        const c = colorAt(j / segments);
        for (let k = 0; k <= radial; k++) c.toArray(col, (j * (radial + 1) + k) * 3);
      }
      this.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
  }

  update(points: THREE.Vector3[]): void {
    const { segments: S, radial: R, centers, T, N, B, n } = this;
    this.curve.points = points;
    for (let j = 0; j <= S; j++) this.curve.getPoint(j / S, centers[j]);
    const pos = this.position.array as Float32Array;
    const nor = this.normal.array as Float32Array;
    const arc = this.arc.array as Float32Array;
    let s = 0;
    for (let j = 0; j <= S; j++) {
      const P = centers[j];
      if (j > 0) s += P.distanceTo(centers[j - 1]);
      T.subVectors(centers[Math.min(j + 1, S)], centers[Math.max(j - 1, 0)]);
      if (T.lengthSq() < 1e-10) T.set(0, 1, 0);
      T.normalize();
      N.crossVectors(T, Z);
      if (N.lengthSq() < 1e-8) N.crossVectors(T, X);
      N.normalize();
      B.crossVectors(N, T).normalize();
      const r = this.radiusAt(j / S);
      for (let k = 0; k <= R; k++) {
        const a = (k / R) * Math.PI * 2;
        n.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        const i = j * (R + 1) + k;
        pos[i * 3] = P.x + n.x * r;
        pos[i * 3 + 1] = P.y + n.y * r;
        pos[i * 3 + 2] = P.z + n.z * r;
        nor[i * 3] = n.x;
        nor[i * 3 + 1] = n.y;
        nor[i * 3 + 2] = n.z;
        arc[i] = s;
      }
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
    this.arc.needsUpdate = true;
  }
}
