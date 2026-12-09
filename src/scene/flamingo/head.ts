import * as THREE from 'three';
import { TaperedTube } from './tube';
import { clamp, damp, lerp } from '../../util/math';

/* All head geometry is modelled in "head units": skull radius 15, face toward +z,
   beak forward (+z) and bent down. The rig is scaled to the layout unit at runtime. */

export interface Expression {
  upper: number; // upper lid closedness 0..1
  lower: number; // lower lid closedness 0..1
  browInner: number; // + worried (inner ends up), − determined/angry
  browRaise: number; // vertical brow offset
  browAsym: number; // + raises the near brow, lowers the far one (quizzical)
  pupil: number; // pupil scale
  blush: number; // 0..1
  smile: number; // −1 frown … +1 smile (beak corner)
}

const E = (o: Expression) => o;
export const EXPRESSIONS = {
  neutral: E({ upper: 0.3, lower: 0.08, browInner: 0, browRaise: 0, browAsym: 0, pupil: 1, blush: 0.15, smile: 0.3 }),
  relaxed: E({ upper: 0.44, lower: 0.12, browInner: 0, browRaise: 0.25, browAsym: 0.25, pupil: 1, blush: 0.3, smile: 0.75 }),
  happy: E({ upper: 0.56, lower: 0.42, browInner: 0.1, browRaise: 0.6, browAsym: 0, pupil: 1, blush: 0.6, smile: 1 }),
  curious: E({ upper: 0.1, lower: 0.04, browInner: 0, browRaise: 0.5, browAsym: 0.7, pupil: 1.1, blush: 0.15, smile: 0.25 }),
  surprised: E({ upper: 0, lower: 0, browInner: 0.15, browRaise: 1.1, browAsym: 0, pupil: 0.7, blush: 0, smile: -0.25 }),
  confused: E({ upper: 0.18, lower: 0.1, browInner: 0.35, browRaise: 0.3, browAsym: 1, pupil: 0.95, blush: 0, smile: -0.45 }),
  disappointed: E({ upper: 0.55, lower: 0.06, browInner: 0.95, browRaise: -0.15, browAsym: 0, pupil: 1.15, blush: 0, smile: -1 }),
  determined: E({ upper: 0.4, lower: 0.3, browInner: -0.95, browRaise: -0.45, browAsym: 0, pupil: 0.95, blush: 0, smile: -0.1 }),
  pleased: E({ upper: 0.52, lower: 0.4, browInner: 0.1, browRaise: 0.6, browAsym: 0, pupil: 1, blush: 0.75, smile: 1 }),
  sulky: E({ upper: 0.62, lower: 0.14, browInner: 0.35, browRaise: -0.45, browAsym: 0, pupil: 1, blush: 0, smile: -0.75 }),
};
export type ExpressionName = keyof typeof EXPRESSIONS;

export interface FlamingoMaterials {
  skin: THREE.MeshStandardMaterial;
  tuft: THREE.MeshStandardMaterial;
  beak: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  iris: THREE.MeshStandardMaterial;
  pupil: THREE.MeshBasicMaterial;
  highlight: THREE.MeshBasicMaterial;
  line: THREE.MeshStandardMaterial;
  brow: THREE.MeshStandardMaterial;
  blush: THREE.MeshBasicMaterial;
  phone: THREE.MeshStandardMaterial;
  phoneGlow: THREE.MeshBasicMaterial;
}

const lidAngle = (c: number) => lerp(-1.05, 1.5, c);
const lowerAngle = (c: number) => lerp(-1.35, 1.5, c);

function orient(obj: THREE.Object3D, pos: THREE.Vector3, normal: THREE.Vector3) {
  const m = new THREE.Matrix4().lookAt(pos.clone().add(normal), pos, new THREE.Vector3(0, 1, 0));
  obj.position.copy(pos);
  obj.quaternion.setFromRotationMatrix(m);
}

function surface(yaw: number, elev: number, r: number) {
  const n = new THREE.Vector3(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev));
  return { n, p: n.clone().multiplyScalar(r) };
}

class Eye {
  readonly group = new THREE.Group();
  private irisGroup = new THREE.Group();
  private pupil: THREE.Mesh;
  private upper = new THREE.Group();
  private lower = new THREE.Group();
  readonly brow: THREE.Mesh;

  constructor(readonly side: -1 | 1, m: FlamingoMaterials) {
    const R = 5.3;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), m.white);
    sclera.scale.z = 0.72;
    this.group.add(sclera);

    const front = R * 0.72;
    const iris = new THREE.Mesh(new THREE.SphereGeometry(3.2, 28, 16), m.iris);
    iris.scale.z = 0.32;
    iris.position.z = front - 0.75;
    this.pupil = new THREE.Mesh(new THREE.SphereGeometry(1.85, 20, 12), m.pupil);
    this.pupil.scale.z = 0.3;
    this.pupil.position.z = front - 0.25;
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), m.highlight);
    hl.position.set(0.95, 1.1, front + 0.2);
    const hl2 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 6), m.highlight);
    hl2.position.set(-0.9, -0.95, front + 0.15);
    this.irisGroup.add(iris, this.pupil, hl, hl2);
    this.group.add(this.irisGroup);

    // Eyelids: skin hemispheres pivoting around the eye's x axis.
    const lidGeo = new THREE.SphereGeometry(R + 0.35, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const upperLid = new THREE.Mesh(lidGeo, m.skin);
    upperLid.scale.z = 0.8;
    // eyeliner along the lid rim (front half) + lashes at the outer corner
    const liner = new THREE.Mesh(new THREE.TorusGeometry(R + 0.35, 0.42, 6, 32, Math.PI), m.line);
    liner.rotation.x = Math.PI / 2;
    liner.scale.set(1, 1, 1);
    const linerWrap = new THREE.Group();
    linerWrap.scale.z = 0.8;
    linerWrap.add(liner);
    this.upper.add(upperLid, linerWrap);
    const outer = side; // outer corner direction along eye-local x
    for (let i = 0; i < 2; i++) {
      const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.0 - i * 0.4, 3, 6), m.line);
      const a = (0.2 + i * 0.32) * Math.PI; // around the rim, from the outer corner
      const x = Math.cos(a) * (R + 0.4) * outer;
      const z = Math.sin(a) * (R + 0.4) * 0.8;
      lash.position.set(x * 1.02, 0.6, z);
      lash.rotation.z = -outer * (0.9 + i * 0.25);
      this.upper.add(lash);
    }
    this.group.add(this.upper);

    const lowerWrap = new THREE.Group();
    lowerWrap.rotation.z = Math.PI;
    const lowerLid = new THREE.Mesh(lidGeo, m.skin);
    lowerLid.scale.z = 0.8;
    this.lower.add(lowerLid);
    lowerWrap.add(this.lower);
    this.group.add(lowerWrap);

    this.brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 4.6, 4, 10), m.brow);
    this.brow.rotation.z = Math.PI / 2;
    this.group.add(this.brow);
  }

  apply(e: Expression, blink: number, look: THREE.Vector2, near: number) {
    this.upper.rotation.x = lidAngle(lerp(e.upper, 1, blink));
    this.lower.rotation.x = lowerAngle(e.lower);
    this.irisGroup.position.set(look.x * 1.5, look.y * 1.3, 0);
    const ps = e.pupil;
    this.pupil.scale.set(ps, ps, 0.3);
    const asym = e.browAsym * (near > 0.5 ? 1 : -0.6);
    this.brow.position.set(0, 5.6 + e.browRaise * 1.3 + asym * 1.0, 3.4);
    this.brow.rotation.z = Math.PI / 2 - this.side * e.browInner * 0.58 + asym * 0.18 * this.side;
  }
}

export class HeadRig {
  /** Positioned/rotated in world space by the character controller. */
  readonly group = new THREE.Group();
  /** Scaled to the layout unit. */
  readonly scaled = new THREE.Group();
  /** World position of this marker = beak contact point. */
  readonly beakTip = new THREE.Object3D();
  private eyes: Eye[];
  private blushes: THREE.Mesh[] = [];
  private smiles: THREE.Mesh[] = [];
  private smileValue = 99;
  private tufts: { pivot: THREE.Group; rest: number; ang: number; vel: number }[] = [];
  private m: FlamingoMaterials;

  /** Local direction of the beak (base→tip), used to aim it. */
  static readonly BEAK_DROP = Math.atan2(11.5, 15.5);

  constructor(m: FlamingoMaterials) {
    this.m = m;
    this.group.rotation.order = 'YXZ';
    this.group.add(this.scaled);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(15, 40, 28), m.skin);
    skull.scale.set(1, 0.95, 0.98);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(9, 28, 20), m.skin);
    cheek.position.set(0, -4.5, 7.5);
    this.scaled.add(skull, cheek);

    // Beak: pale base, soft pink band, black hooked tip.
    const beakPts = [
      new THREE.Vector3(0, -2.6, 9.5),
      new THREE.Vector3(0, -3.4, 16.5),
      new THREE.Vector3(0, -5.2, 22),
      new THREE.Vector3(0, -9.6, 25.6),
      new THREE.Vector3(0, -14.1, 25.2),
    ];
    const pale = new THREE.Color('#f8e6e0');
    const bandCol = new THREE.Color('#f3b9c2');
    const black = new THREE.Color('#1d191b');
    const beak = new TaperedTube(
      32,
      18,
      (t) => (t < 0.35 ? lerp(5.6, 4.4, t / 0.35) : t < 0.7 ? lerp(4.4, 3.0, (t - 0.35) / 0.35) : lerp(3.0, 0.25, Math.pow((t - 0.7) / 0.3, 1.4))),
      (t) => (t < 0.42 ? pale.clone() : t < 0.56 ? pale.clone().lerp(bandCol, (t - 0.42) / 0.14) : t < 0.6 ? bandCol.clone().lerp(black, (t - 0.56) / 0.04) : black.clone()),
    );
    beak.update(beakPts);
    beak.geometry.computeBoundingSphere();
    const beakMesh = new THREE.Mesh(beak.geometry, m.beak);
    this.scaled.add(beakMesh);
    this.beakTip.position.set(0, -14.6, 25.0);
    this.scaled.add(this.beakTip);

    // Eyes (side −1 faces the camera in the resting three-quarter profile).
    this.eyes = [new Eye(-1, m), new Eye(1, m)];
    for (const eye of this.eyes) {
      const { n, p } = surface(eye.side * 0.62, 0.2, 12.6);
      orient(eye.group, p, n);
      this.scaled.add(eye.group);
      const b = surface(eye.side * 0.98, -0.22, 14.75);
      const blush = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), m.blush.clone());
      orient(blush, b.p, b.n);
      this.blushes.push(blush);
      this.scaled.add(blush);
    }

    // Beak-corner smile lines (rebuilt only when the smile changes).
    for (let i = 0; i < 2; i++) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m.line);
      this.smiles.push(mesh);
      this.scaled.add(mesh);
    }

    // Feather tuft: three tapered quills with spring wobble.
    const tuftDefs = [
      { base: new THREE.Vector3(0.5, 13.6, 4.5), len: 6.5, back: 2.5, rest: 0.15 },
      { base: new THREE.Vector3(-0.8, 14.4, 0.8), len: 8.5, back: 4, rest: 0.0 },
      { base: new THREE.Vector3(0.6, 13.5, -3.2), len: 7, back: 5, rest: -0.15 },
    ];
    for (const d of tuftDefs) {
      const tube = new TaperedTube(14, 8, (t) => lerp(1.9, 0.12, Math.pow(t, 0.8)));
      tube.update([
        new THREE.Vector3(0, -1.5, 0),
        new THREE.Vector3(0, d.len * 0.45, -d.back * 0.3),
        new THREE.Vector3(0, d.len * 0.85, -d.back * 0.8),
        new THREE.Vector3(0, d.len, -d.back * 1.4),
      ]);
      tube.geometry.computeBoundingSphere();
      const pivot = new THREE.Group();
      pivot.position.copy(d.base);
      pivot.rotation.x = d.rest;
      pivot.add(new THREE.Mesh(tube.geometry, m.tuft));
      this.scaled.add(pivot);
      this.tufts.push({ pivot, rest: d.rest, ang: 0, vel: 0 });
    }

    // Over-ear headphones.
    const band = new THREE.Mesh(new THREE.TorusGeometry(16.7, 1.55, 10, 48, Math.PI), m.phone);
    band.position.set(0, -0.8, -3);
    band.rotation.x = -0.12;
    this.scaled.add(band);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 4.6, 32), m.phone);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * 16.6, -1.8, -3);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.55, 8, 32), m.phoneGlow);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(s * 19.0, -1.8, -3);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.6, 24), m.phone);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(s * 19.0, -1.8, -3);
      this.scaled.add(cup, ring, cap);
    }
  }

  setScale(u: number) {
    this.scaled.scale.setScalar(u);
  }

  /** Which eye faces the camera more (1 = side +1). */
  private nearEye(): number {
    return this.group.rotation.y < 0 ? 1 : 0;
  }

  apply(e: Expression, blink: number, look: THREE.Vector2, level: number) {
    const near = this.nearEye();
    this.eyes[0].apply(e, blink, look, near === 0 ? 1 : 0);
    this.eyes[1].apply(e, blink, look, near === 1 ? 1 : 0);
    const frontal = Math.abs(this.group.rotation.y) < 0.7;
    this.eyes[0].brow.visible = near === 0 || frontal;
    this.eyes[1].brow.visible = near === 1 || frontal;
    for (const b of this.blushes) (b.material as THREE.MeshBasicMaterial).opacity = clamp(e.blush) * 0.5;
    if (Math.abs(e.smile - this.smileValue) > 0.02) this.rebuildSmile(e.smile);
    this.m.phoneGlow.color.setRGB(1, 0.42 + level * 0.3, 0.56 + level * 0.25);
  }

  /** Secondary motion for the tuft, driven by the head's vertical acceleration. */
  wobble(accel: number, dt: number, reduced: boolean) {
    for (const t of this.tufts) {
      const force = reduced ? 0 : clamp(-accel * 0.00006, -0.6, 0.6);
      t.vel += (force - t.ang * 90) * dt;
      t.vel = damp(t.vel, 0, 6, dt);
      t.ang += t.vel * dt;
      t.pivot.rotation.x = t.rest + t.ang;
    }
  }

  private rebuildSmile(smile: number) {
    this.smileValue = smile;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(s * 3.4, -6.3, 18.5),
        new THREE.Vector3(s * 5.0, -5.8, 14.2),
        new THREE.Vector3(s * 5.6, -5.0 + smile * 2.0, 10.6 + Math.abs(smile) * 0.4),
      );
      const g = new THREE.TubeGeometry(curve, 10, 0.36, 5, false);
      this.smiles[i].geometry.dispose();
      this.smiles[i].geometry = g;
    }
  }
}
