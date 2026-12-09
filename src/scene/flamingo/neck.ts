import * as THREE from 'three';

/**
 * Verlet particle chain for the flexible neck. Each particle is softly pulled toward
 * a target pose (designed shape / reach route) and distance constraints keep the
 * segments at the current rest length, which grows when the neck extends. The beak
 * never stretches: only these segments lengthen.
 */
export class NeckSim {
  readonly pos: THREE.Vector3[];
  readonly prev: THREE.Vector3[];
  readonly target: THREE.Vector3[];
  segLen = 1;
  private d = new THREE.Vector3();

  constructor(readonly n: number) {
    this.pos = Array.from({ length: n }, () => new THREE.Vector3());
    this.prev = Array.from({ length: n }, () => new THREE.Vector3());
    this.target = Array.from({ length: n }, () => new THREE.Vector3());
  }

  snapToTarget(): void {
    for (let i = 0; i < this.n; i++) {
      this.pos[i].copy(this.target[i]);
      this.prev[i].copy(this.target[i]);
    }
  }

  step(
    base: THREE.Vector3,
    stiffness: (i: number) => number,
    damping: number,
    pin: THREE.Vector3 | null,
    pinW: number,
    iterations = 8,
  ): void {
    const { pos, prev, target, n, d } = this;
    for (let i = 1; i < n; i++) {
      const p = pos[i];
      const q = prev[i];
      const t = target[i];
      const k = stiffness(i);
      const vx = (p.x - q.x) * damping;
      const vy = (p.y - q.y) * damping;
      const vz = (p.z - q.z) * damping;
      q.copy(p);
      p.x += vx + (t.x - p.x) * k;
      p.y += vy + (t.y - p.y) * k;
      p.z += vz + (t.z - p.z) * k;
    }
    pos[0].copy(base);
    prev[0].copy(base);
    const pinned = pin !== null && pinW > 0;
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < n - 1; i++) {
        const a = pos[i];
        const b = pos[i + 1];
        d.subVectors(b, a);
        const len = d.length() || 1e-6;
        const diff = (len - this.segLen) / len;
        let wa = i === 0 ? 0 : 0.5;
        let wb = i === 0 ? 1 : 0.5;
        if (pinned && i + 1 === n - 1 && pinW >= 0.999) {
          wb = 0;
          wa = i === 0 ? 0 : 1;
        }
        a.addScaledVector(d, diff * wa);
        b.addScaledVector(d, -diff * wb);
      }
      if (pinned) pos[n - 1].lerp(pin!, pinW);
    }
  }
}
