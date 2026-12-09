import * as THREE from 'three';
import { NeckSim } from './neck';
import { TaperedTube } from './tube';
import { EXPRESSIONS, HeadRig, type Expression, type ExpressionName, type FlamingoMaterials } from './head';
import type { Layout } from '../layout';
import type { SceneTheme } from '../theme';
import type { ControllerEvent } from '../../state/musicController';
import { clamp, damp, easeInOutCubic, easeInOutSine, lerp, rand, smoothstep } from '../../util/math';

export type FlamingoState =
  | 'idle'
  | 'dancing'
  | 'reacting'
  | 'reaching'
  | 'pressing'
  | 'recovering'
  | 'sulking'
  | 'cancelled';

export interface FrameInput {
  dt: number;
  time: number;
  layout: Layout;
  beat: number | null;
  level: number;
  reducedMotion: boolean;
  pointer: THREE.Vector2 | null;
  pointerAge: number;
}

const N = 34; // neck particles
const HEAD_SCALE = 1.42;
const Z_NECK = 20;
const Z_HEAD = 40;
const IDLE_DIR = new THREE.Vector2(0.83, -0.55);
/** Beak direction for the final approach to the switch (left and slightly up). */
const FINAL_DIR = new THREE.Vector2(-0.99, 0.06).normalize();
const PHYS_DT = 1 / 120;

/** Adds a fresnel rim light and (optionally) the zero-window clip to a standard material. */
function patchMaterial(
  mat: THREE.Material,
  rim: { color: { value: THREE.Color }; strength: { value: number } } | null,
  clip: { center: { value: THREE.Vector2 }; radius: { value: number }; len: { value: number } } | null,
) {
  mat.customProgramCacheKey = () => `flamingo-rim${rim ? 1 : 0}-clip${clip ? 1 : 0}`;
  mat.onBeforeCompile = (shader) => {
    if (rim) {
      shader.uniforms.uRimColor = rim.color;
      shader.uniforms.uRimStrength = rim.strength;
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform vec3 uRimColor;\nuniform float uRimStrength;\nvoid main() {')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float rimF = pow(1.0 - clamp(dot(normalize(normal), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 2.4);
          totalEmissiveRadiance += uRimColor * rimF * uRimStrength;`,
        );
    }
    if (clip) {
      shader.uniforms.uClipCenter = clip.center;
      shader.uniforms.uClipRadius = clip.radius;
      shader.uniforms.uClipLen = clip.len;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute float aS;\nvarying float vS;\nvarying vec2 vWorldXY;\nvoid main() {\n  vS = aS;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vWorldXY = (modelMatrix * vec4(transformed, 1.0)).xy;');
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        `uniform vec2 uClipCenter;
        uniform float uClipRadius;
        uniform float uClipLen;
        varying float vS;
        varying vec2 vWorldXY;
        void main() {
          if (vS < uClipLen && distance(vWorldXY, uClipCenter) > uClipRadius) discard;`,
      );
    }
  };
}

function aim(dir: THREE.Vector2): { yaw: number; pitch: number } {
  const len = dir.length() || 1;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const pe = Math.asin(clamp(-dy, -0.95, 0.95));
  const yaw = clamp(Math.asin(clamp(dx / Math.cos(pe), -1, 1)), -1.2, 1.2);
  return { yaw, pitch: pe - HeadRig.BEAK_DROP };
}

export class Flamingo {
  readonly group = new THREE.Group();
  readonly head: HeadRig;
  state: FlamingoState = 'idle';
  /** reach progress 0..1 */
  p = 0;
  onContact: (token: number) => boolean = () => false;
  onPress: () => void = () => {};
  readonly debug = {
    contacts: 0,
    lastContactDist: -1,
    lastContactTime: 0,
    lastContactForced: false,
    beakTip: new THREE.Vector3(),
    contactPoint: new THREE.Vector3(),
    route: [] as THREE.Vector3[],
    headRadius: 0,
    neckRadius: 0,
    neck: [] as THREE.Vector3[],
  };

  private neck = new NeckSim(N);
  private tube: TaperedTube;
  private neckMesh: THREE.Mesh;
  private neckShadow: THREE.Mesh;
  private headShadow: THREE.Mesh;
  private shadowMat: THREE.MeshBasicMaterial;
  private headShadowMat: THREE.MeshBasicMaterial;
  private mats: FlamingoMaterials;
  private rim = { color: { value: new THREE.Color('#ffd9e0') }, strength: { value: 0.3 } };
  private clip = { center: { value: new THREE.Vector2() }, radius: { value: 0 }, len: { value: 0 } };

  private t = 0;
  private clock = 0;
  private token = 0;
  private musicOn = false;
  /** True until the visitor first turns the music on. */
  private inviting = true;
  private reachDur = 1.3;
  private danceAmt = 0;
  private expr: Expression = { ...EXPRESSIONS.relaxed };
  private yaw = 1;
  private pitch = 0;
  private roll = 0;
  private blinkIn = 2.5;
  private blinkT = -1;
  private look = new THREE.Vector2();
  private glance = new THREE.Vector3();
  private glanceIn = 2;
  private goal = new THREE.Vector3();
  private goalValid = false;
  private beakVec = new THREE.Vector3();
  private corr = new THREE.Vector3();
  private route = new THREE.CatmullRomCurve3([], false, 'centripetal');
  private routePts = Array.from({ length: 10 }, () => new THREE.Vector3());
  private idleCurve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  private tubePts = Array.from({ length: N }, () => new THREE.Vector3());
  private acc = 0;
  private snapped = false;
  private uCur = 1;
  private headVel = 0;
  private lastHeadY = 0;
  private base = new THREE.Vector3();
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector2();
  private tip = new THREE.Vector3();
  private contactPt = new THREE.Vector3();

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: '#f593a8', roughness: 0.62, emissive: '#ff6b8b', emissiveIntensity: 0.06 });
    const neckMat = skin.clone();
    const tuft = new THREE.MeshStandardMaterial({ color: '#ec7590', roughness: 0.6 });
    patchMaterial(skin, this.rim, null);
    patchMaterial(neckMat, this.rim, this.clip);
    patchMaterial(tuft, this.rim, null);
    this.mats = {
      skin,
      tuft,
      beak: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
      white: new THREE.MeshStandardMaterial({ color: '#fffaf6', roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.12 }),
      iris: new THREE.MeshStandardMaterial({ color: '#3a2219', roughness: 0.35 }),
      pupil: new THREE.MeshBasicMaterial({ color: '#0d0a0a' }),
      highlight: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      line: new THREE.MeshStandardMaterial({ color: '#2a171c', roughness: 0.6 }),
      brow: new THREE.MeshStandardMaterial({ color: '#c94f6c', roughness: 0.6 }),
      blush: new THREE.MeshBasicMaterial({ color: '#ff6f86', transparent: true, opacity: 0.2, depthWrite: false }),
      phone: new THREE.MeshStandardMaterial({ color: '#1e2527', roughness: 0.42, metalness: 0.15 }),
      phoneGlow: new THREE.MeshBasicMaterial({ color: '#ff7a96' }),
    };

    this.tube = new TaperedTube(56, 14, (t) => lerp(7.6, 5.6, t) * this.uCur);
    this.neckMesh = new THREE.Mesh(this.tube.geometry, neckMat);
    this.neckMesh.frustumCulled = false;

    this.shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.12, depthWrite: false });
    patchMaterial(this.shadowMat, null, this.clip);
    this.neckShadow = new THREE.Mesh(this.tube.geometry, this.shadowMat);
    this.neckShadow.frustumCulled = false;
    this.headShadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.12, depthWrite: false });
    this.headShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.headShadowMat);

    this.head = new HeadRig(this.mats);
    this.group.add(this.neckShadow, this.headShadow, this.neckMesh, this.head.group);
  }

  setTheme(t: SceneTheme) {
    this.rim.color.value.copy(t.rim);
    this.rim.strength.value = t.rimStrength;
    this.shadowMat.color.copy(t.shadow);
    this.shadowMat.opacity = t.shadowOpacity;
    this.headShadowMat.color.copy(t.shadow);
    this.headShadowMat.opacity = t.shadowOpacity * 0.6;
  }

  handle(e: ControllerEvent) {
    switch (e.type) {
      case 'started':
        this.musicOn = true;
        this.inviting = false;
        if (e.by === 'user') this.enter('dancing');
        break;
      case 'stopped':
        this.musicOn = false;
        if (e.willReach) {
          this.token = e.token;
          this.enter('reacting');
        } else {
          this.enter('sulking');
        }
        break;
      case 'reachCancelled':
        this.enter('cancelled');
        break;
      case 'error':
        this.musicOn = false;
        if (this.state === 'pressing' || this.state === 'recovering' || this.state === 'dancing') this.enter('sulking');
        break;
    }
  }

  private enter(s: FlamingoState) {
    this.state = s;
    this.t = 0;
    if (s === 'reaching') this.goalValid = false;
  }

  private computeContact(L: Layout, out: THREE.Vector3) {
    const k = L.knob;
    if (this.state === 'pressing') return out.set(k.x + k.r * 0.2, k.y, Z_HEAD);
    return out.set(k.x + k.r * 0.45, k.y, Z_HEAD);
  }

  update(f: FrameInput) {
    const { dt, layout: L } = f;
    const reduced = f.reducedMotion;
    this.t += dt;
    this.clock += dt;
    const u = L.u;
    this.uCur = u;
    const r = L.innerR;
    const R = L.outerR;
    const cx = L.cx;
    const cy = L.cy;
    const hr = 15 * u * HEAD_SCALE;
    this.head.setScale(u * HEAD_SCALE);
    const contact = this.computeContact(L, this.contactPt);
    const headPos = this.neck.pos[N - 1];

    // ------------------------------------------------------------ behaviour script
    let exprName: ExpressionName = 'relaxed';
    let lookAt: THREE.Vector3 | null = null;
    let rollGoal = 0;
    let pitchOff = 0;
    let towardSwitch = 0;
    let lookAtViewer = false;
    const T = this.t;
    switch (this.state) {
      case 'idle': {
        this.glanceIn -= dt;
        if (this.inviting) {
          // Before the first play: look down at the switch, then up at the visitor, repeat.
          const phase = this.clock % 2.6;
          if (phase < 1.3) {
            lookAt = contact;
            lookAtViewer = true; // keep facing the screen, just look down
            pitchOff = 0.38;
            exprName = 'curious';
          } else {
            lookAt = this.v.set(headPos.x, headPos.y, 0).clone();
            lookAtViewer = true;
            pitchOff = -0.05;
            exprName = 'relaxed';
          }
        } else if (f.pointer && f.pointerAge < 2.5) {
          lookAt = this.v.set(f.pointer.x, f.pointer.y, 0).clone();
          exprName = f.pointerAge < 0.8 ? 'curious' : 'relaxed';
        } else {
          if (this.glanceIn <= 0) {
            this.glance.set(cx + rand(-2.5, 2.5) * r, cy + rand(-1.5, 1.8) * r, 0);
            this.glanceIn = rand(2.2, 5);
          }
          lookAt = this.glance;
        }
        rollGoal = 0.07 * Math.sin(this.clock * 0.7);
        break;
      }
      case 'dancing':
        exprName = 'happy';
        break;
      case 'reacting':
        if (T < 0.35) exprName = 'surprised';
        else if (T < 1.1) {
          exprName = 'confused';
          lookAt = contact;
          rollGoal = 0.3;
        } else if (T < 1.75) {
          exprName = 'disappointed';
          lookAt = contact;
          rollGoal = -0.08;
          pitchOff = 0.14;
        } else {
          exprName = 'determined';
          lookAt = contact;
          towardSwitch = 0.35;
        }
        if (T >= 2.15) {
          this.reachDur = reduced ? 2.2 : 1.35;
          this.enter('reaching');
        }
        break;
      case 'reaching':
        exprName = 'determined';
        lookAt = contact;
        break;
      case 'pressing':
        exprName = 'pleased';
        lookAt = contact;
        if (T >= 0.3) this.enter('recovering');
        break;
      case 'recovering':
        exprName = 'pleased';
        if (this.p <= 0 && T > 0.5) this.enter(this.musicOn ? 'dancing' : 'idle');
        break;
      case 'sulking':
        if (T < 0.3) exprName = 'surprised';
        else if (T < 1.8) {
          exprName = 'disappointed';
          lookAt = contact;
          pitchOff = 0.12;
        } else if (T < 3.8) {
          exprName = 'sulky';
          lookAt = this.v.set(cx - 2 * r, cy - 1.5 * r, 0).clone();
          pitchOff = 0.1;
        } else this.enter('idle');
        break;
      case 'cancelled':
        if (T < 0.35) exprName = 'surprised';
        else {
          exprName = 'sulky';
          lookAt = this.v.set(cx - 2 * r, cy - 1.2 * r, 0).clone();
          pitchOff = 0.08;
        }
        if (this.p <= 0 && T > 2.4) this.enter('idle');
        break;
    }

    // ------------------------------------------------------------ dance + idle pose
    const danceTarget = !reduced && (this.state === 'dancing' || (this.state === 'recovering' && this.musicOn && this.p < 0.25)) ? 1 : 0;
    this.danceAmt = damp(this.danceAmt, danceTarget, danceTarget ? 4 : 7, dt);
    const da = this.danceAmt;
    const b = f.beat ?? 0;
    const ph = b - Math.floor(b);
    const bob = -Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * ph), 2) * 7 * u;
    const sway = Math.sin(Math.PI * b) * 8 * u;
    const breathe = reduced ? 0 : Math.sin(this.clock * 1.7) * 1.1 * u;
    rollGoal += da * 0.17 * Math.sin(Math.PI * b + 0.4);
    pitchOff += da * 0.12 * (0.5 + 0.5 * Math.cos(2 * Math.PI * ph));

    this.base.set(cx + 0.02 * r, cy - R - 0.14 * r, Z_NECK);
    const ic = this.idleCurve;
    ic.v0.copy(this.base);
    ic.v1.set(cx + 0.62 * r, cy - 0.5 * r, Z_NECK);
    ic.v2.set(cx - 0.62 * r - sway * 0.9 * da, cy + 0.02 * r, Z_NECK);
    ic.v3.set(cx - 0.1 * r + sway * da, cy + 0.42 * r + bob * da + breathe, Z_NECK);
    ic.updateArcLengths();
    const idleLen = ic.getLength();

    // ------------------------------------------------------------ reach progress
    if (this.state === 'reaching' || this.state === 'pressing') this.p = Math.min(1, this.p + dt / this.reachDur);
    else this.p = Math.max(0, this.p - dt / (reduced ? 1.6 : 1.05));
    const ease = reduced ? easeInOutSine(this.p) : easeInOutCubic(this.p);
    const blend = smoothstep(0, 0.12, this.p);

    // Goal: head position that puts the beak tip on the contact point, solved for the
    // final approach pose (beak pointing left/up, head below-right of the switch, clear
    // of the copy), plus a closed-loop correction from the measured beak-tip error.
    const hg = this.head.group;
    const fa = aim(FINAL_DIR);
    hg.position.set(0, 0, 0);
    hg.rotation.set(fa.pitch, fa.yaw, 0);
    hg.updateMatrixWorld(true);
    this.head.beakTip.getWorldPosition(this.beakVec);
    if (!this.goalValid) {
      this.corr.set(0, 0, 0);
      this.goalValid = true;
    }
    this.goal.set(contact.x - this.beakVec.x + this.corr.x, contact.y - this.beakVec.y + this.corr.y, Z_NECK);

    let Lp = idleLen;
    let routeLen = 0;
    if (this.p > 0 || this.state === 'reaching') {
      routeLen = this.buildRoute(L, hr);
      const L0 = this.routeLenTo(3);
      Lp = lerp(Math.min(L0, routeLen), routeLen, ease);
    }

    // ------------------------------------------------------------ neck targets
    const neck = this.neck;
    for (let i = 0; i < N; i++) {
      const tt = i / (N - 1);
      const tgt = neck.target[i];
      ic.getPointAt(tt, tgt);
      if (blend > 0 && routeLen > 0) {
        const s = Math.min(1, (tt * Lp) / routeLen);
        this.route.getPointAt(s, this.v);
        tgt.lerp(this.v, blend);
      }
      tgt.z = Z_NECK;
    }
    neck.segLen = lerp(idleLen, Lp, blend) / (N - 1);
    if (!this.snapped) {
      neck.snapToTarget();
      this.snapped = true;
    }

    const reachingish = this.state === 'reaching' || this.state === 'pressing';
    const pinW = reachingish ? smoothstep(0.8, 1, this.p) : 0;
    const damping = reduced ? 0.55 : this.p > 0 ? 0.86 : 0.9;
    const kBase = reduced ? 0.4 : this.p > 0 ? 0.2 : 0.1;
    const kHead = reduced ? 0.5 : this.p > 0 ? 0.32 : 0.3;
    const stiff = (i: number) => lerp(kBase, kHead, i / (N - 1));
    this.acc += dt;
    let steps = 0;
    while (this.acc >= PHYS_DT && steps < 8) {
      neck.step(this.base, stiff, damping, pinW > 0 ? this.goal : null, pinW);
      this.acc -= PHYS_DT;
      steps++;
    }
    if (steps === 8) this.acc = 0;

    // ------------------------------------------------------------ head orientation
    const dir = this.v2.copy(IDLE_DIR);
    const toC = new THREE.Vector2(contact.x - headPos.x, contact.y - headPos.y).normalize();
    if (this.p > 0 && routeLen > 0) {
      const tan = this.route.getTangentAt(clamp(Lp / routeLen, 0, 1));
      const travel = new THREE.Vector2(tan.x, tan.y).normalize();
      travel.lerp(FINAL_DIR, smoothstep(0.7, 0.97, this.p)).normalize();
      dir.lerp(travel, smoothstep(0.05, 0.35, this.p)).normalize();
    }
    if (towardSwitch > 0) dir.lerp(toC, towardSwitch).normalize();
    const a = aim(dir);
    let yawGoal = a.yaw;
    if (lookAtViewer) yawGoal = 0.3; // face the screen (no sideways turn)
    else if (lookAt && this.p === 0) yawGoal += clamp((lookAt.x - headPos.x) / (4 * r), -0.22, 0.22);
    const rate = reduced ? 5 : this.p > 0 ? 10 : 7;
    this.yaw = damp(this.yaw, yawGoal, rate, dt);
    this.pitch = damp(this.pitch, a.pitch + pitchOff, rate, dt);
    this.roll = damp(this.roll, rollGoal * (1 - this.p), rate, dt);

    hg.position.set(headPos.x, headPos.y, Z_HEAD);
    hg.rotation.set(this.pitch, this.yaw, this.roll);
    hg.updateMatrixWorld(true);
    this.head.beakTip.getWorldPosition(this.tip);
    // residual correction once the head has arrived (removes orientation lag error)
    if ((this.state === 'reaching' && this.p >= 0.97) || this.state === 'pressing') {
      const k = Math.min(1, dt * 10);
      this.corr.x = clamp(this.corr.x + (contact.x - this.tip.x) * k, -hr, hr);
      this.corr.y = clamp(this.corr.y + (contact.y - this.tip.y) * k, -hr, hr);
    }

    // tuft wobble from vertical acceleration
    const vy = dt > 0 ? (headPos.y - this.lastHeadY) / dt : 0;
    const accel = dt > 0 ? (vy - this.headVel) / dt : 0;
    this.headVel = vy;
    this.lastHeadY = headPos.y;
    this.head.wobble(accel, dt, reduced);

    // ------------------------------------------------------------ contact detection
    const contactR = Math.max(2.5, L.knob.r * 0.35);
    if (this.state === 'reaching' && this.p >= 0.98) {
      const dist = Math.hypot(this.tip.x - contact.x, this.tip.y - contact.y);
      const forced = this.t > this.reachDur + 3;
      if (dist <= contactR || forced) {
        this.debug.contacts++;
        this.debug.lastContactDist = dist;
        this.debug.lastContactTime = performance.now();
        this.debug.lastContactForced = forced;
        if (forced) console.warn('[flamingo] contact forced after timeout, distance', dist.toFixed(1));
        if (this.onContact(this.token)) this.onPress();
        this.enter('pressing');
      }
    }
    this.debug.beakTip.copy(this.tip);
    this.debug.contactPoint.copy(contact);
    this.debug.headRadius = hr * 1.15;
    this.debug.neckRadius = 7.6 * u;
    this.debug.neck = neck.pos;

    // ------------------------------------------------------------ geometry
    for (let i = 0; i < N; i++) this.tubePts[i].copy(neck.pos[i]);
    this.tube.update(this.tubePts);
    this.clip.center.value.set(cx, cy);
    this.clip.radius.value = R - 0.5;
    this.clip.len.value = 0.9 * r;
    this.neckShadow.position.set(4 * u, -5 * u, -Z_NECK - 40);
    this.headShadow.position.set(headPos.x + 4 * u, headPos.y - 5 * u, -60);
    this.headShadow.scale.setScalar(hr * 0.9);

    // ------------------------------------------------------------ face
    const target = EXPRESSIONS[exprName];
    const er = reduced ? 6 : 9;
    const ex = this.expr;
    (Object.keys(ex) as (keyof Expression)[]).forEach((k) => (ex[k] = damp(ex[k], target[k], er, dt)));
    let upperExtra = 0;
    if (this.state === 'dancing' && !reduced) upperExtra = 0.22 * Math.exp(-ph * 5) * da;

    // blinking
    this.blinkIn -= dt;
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      blink = Math.sin(clamp(this.blinkT / 0.15) * Math.PI);
      if (this.blinkT > 0.15) this.blinkT = -1;
    } else if (this.blinkIn <= 0) {
      this.blinkT = 0;
      this.blinkIn = rand(2, 5);
    }

    // pupils: look target in head-local space
    const lookGoal = new THREE.Vector2(0, 0);
    if (lookAt) {
      const lp = this.v.set(lookAt.x, lookAt.y, Z_HEAD + 260);
      hg.worldToLocal(lp);
      lp.sub(new THREE.Vector3(0, 3 * u, 12 * u)).normalize();
      lookGoal.set(clamp(lp.x / 0.55, -1, 1), clamp(lp.y / 0.55, -1, 1));
    }
    this.look.x = damp(this.look.x, lookGoal.x, 14, dt);
    this.look.y = damp(this.look.y, lookGoal.y, 14, dt);
    const shown = { ...ex, upper: clamp(ex.upper + upperExtra) };
    this.head.apply(shown, blink, this.look, f.level);

    if (routeLen > 0) this.debug.route = this.routePts.map((p) => p.clone());
  }

  /** Route from the neck base, around the copy, to the switch. Returns its length. */
  private buildRoute(L: Layout, hr: number): number {
    const r = L.innerR;
    const R = L.outerR;
    const { cx, cy } = L;
    const P = this.routePts;
    const copyRight = Math.max(...L.copy.map((c) => c.right));
    let sideX = Math.max(copyRight + hr * 1.3 + 10, cx + R * 0.8);
    sideX = Math.min(sideX, L.vw - hr * 1.25 - 4);
    const g = this.goal;
    P[0].copy(this.base);
    // a gentle question-mark arc inside the zero (the neck straightens as it extends)
    P[1].set(cx - 0.02 * r, cy - 0.45 * r, Z_NECK);
    P[2].set(cx - 0.22 * r, cy + 0.08 * r, Z_NECK);
    P[3].set(cx + 0.12 * r, cy + 0.5 * r, Z_NECK);
    P[4].set(cx + 0.68 * r, cy + 0.34 * r, Z_NECK);
    P[5].set(cx + R + hr * 0.8, cy - 0.2 * r, Z_NECK);
    // descend beside the copy, then come in horizontally to the switch from the right
    const sx = Math.max(sideX, g.x + hr * 0.6);
    P[6].set(sx, Math.max(cy - R * 0.95, g.y + hr * 2.2), Z_NECK);
    P[7].set(sx, g.y + hr * 0.7, Z_NECK);
    P[8].set(g.x + hr * 0.7, g.y + hr * 0.05, Z_NECK);
    P[9].set(g.x, g.y, Z_NECK);
    this.route.points = P;
    this.route.updateArcLengths();
    return this.route.getLength();
  }

  private routeLenTo(idx: number): number {
    let s = 0;
    for (let i = 1; i <= idx; i++) s += this.routePts[i].distanceTo(this.routePts[i - 1]);
    return s * 1.06;
  }
}
