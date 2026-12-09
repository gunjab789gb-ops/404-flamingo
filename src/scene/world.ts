import * as THREE from 'three';
import type { Layout } from './layout';
import { RING_RATIO } from './layout';
import type { SceneTheme } from './theme';
import { damp } from '../util/math';

const Z_DISC = -100;
const Z_BARS = -90;
const Z_RING = -20;

const discVert = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const discFrag = /* glsl */ `
uniform vec3 uCenter;
uniform vec3 uEdge;
uniform vec3 uGlow;
uniform vec3 uBeat;
uniform vec2 uGlowPos;
uniform float uLevel;
uniform float uPulse;
varying vec2 vP;
void main() {
  float r = length(vP);
  vec3 col = mix(uCenter, uEdge, smoothstep(0.0, 1.05, r));
  // spotlight behind the head, warmer with the music
  float g = exp(-dot(vP - uGlowPos, vP - uGlowPos) * 2.6);
  col += mix(uGlow, uBeat, uLevel * 0.6) * g * (0.1 + 0.1 * uLevel + 0.06 * uPulse);
  // inner depth: the window reads as a hole, darker toward the rim and the top
  float rimShade = smoothstep(0.72, 1.0, r) * 0.45 + smoothstep(0.5, 1.0, r) * clamp(vP.y, 0.0, 1.0) * 0.25;
  col *= 1.0 - rimShade;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const barFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * (uSize + 2.0);
  float rad = min(uSize.x, uSize.y) * 0.5;
  vec2 q = abs(p) - (uSize * 0.5 - rad);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
  float a = 1.0 - smoothstep(-0.7, 0.7, d);
  gl_FragColor = vec4(uColor, uOpacity * a);
  #include <colorspace_fragment>
}`;
const barVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

class Pill {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor(geo: THREE.PlaneGeometry) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 1 }, uSize: { value: new THREE.Vector2(4, 10) } },
      vertexShader: barVert,
      fragmentShader: barFrag,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
  }
  set(x: number, y: number, z: number, w: number, h: number, rot = 0) {
    this.mesh.position.set(x, y, z);
    this.mesh.scale.set(w + 2, h + 2, 1);
    this.mesh.rotation.z = rot;
    this.mat.uniforms.uSize.value.set(w, h);
  }
}

/** The zero: ring + the flamingo's little world (window, light, waveform, sparks). */
export class ZeroWorld {
  readonly group = new THREE.Group();
  private disc: THREE.Mesh;
  private discMat: THREE.ShaderMaterial;
  private ring: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ color: '#142224' });
  private bars: Pill[] = [];
  private sparks: Pill[] = [];
  private smooth = new Float32Array(14);
  private pulse = 0;

  constructor() {
    this.discMat = new THREE.ShaderMaterial({
      uniforms: {
        uCenter: { value: new THREE.Color() },
        uEdge: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() },
        uBeat: { value: new THREE.Color() },
        uGlowPos: { value: new THREE.Vector2(-0.1, 0.35) },
        uLevel: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: discVert,
      fragmentShader: discFrag,
    });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 128), this.discMat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1 - RING_RATIO, 1, 160, 1), this.ringMat);
    this.group.add(this.disc, this.ring);
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const p = new Pill(geo);
      this.bars.push(p);
      this.group.add(p.mesh);
    }
    for (let i = 0; i < 3; i++) {
      const p = new Pill(geo);
      this.sparks.push(p);
      this.group.add(p.mesh);
    }
  }

  setTheme(t: SceneTheme) {
    const u = this.discMat.uniforms;
    u.uCenter.value.copy(t.worldCenter);
    u.uEdge.value.copy(t.worldEdge);
    u.uGlow.value.copy(t.worldGlow);
    u.uBeat.value.copy(t.worldBeat);
    this.ringMat.color.copy(t.ring);
    for (const b of this.bars) b.mat.uniforms.uColor.value.copy(t.bars);
    for (const s of this.sparks) s.mat.uniforms.uColor.value.copy(t.ring);
  }

  update(L: Layout, dt: number, time: number, beat: number | null, bands: Float32Array, level: number, reduced: boolean, headPos: THREE.Vector3) {
    const { cx, cy, outerR: R, innerR: r } = L;
    this.disc.position.set(cx, cy, Z_DISC);
    this.disc.scale.setScalar(r + 1.5);
    this.ring.position.set(cx, cy, Z_RING);
    this.ring.scale.setScalar(R);

    const ph = beat === null ? 1 : beat - Math.floor(beat);
    const onBeat = beat === null ? 0 : Math.exp(-ph * 6);
    this.pulse = damp(this.pulse, onBeat, 20, dt);
    const du = this.discMat.uniforms;
    du.uLevel.value = level;
    du.uPulse.value = reduced ? 0 : this.pulse;
    du.uGlowPos.value.set((headPos.x - cx) / r, (headPos.y - cy) / r).clampLength(0, 0.6);

    for (let i = 0; i < 14; i++) this.smooth[i] = damp(this.smooth[i], bands[i] ?? 0, 18, dt);

    // Left cluster (9 bars) and right cluster (5 bars), as in the composition guide.
    const w = Math.max(1.5, r * 0.026);
    const idle = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.4);
    const clusters = [
      { n: 9, x: cx - 0.5 * r, y: cy - 0.3 * r, gap: r * 0.068, maxH: r * 0.42, offset: 0 },
      { n: 5, x: cx + 0.62 * r, y: cy - 0.3 * r, gap: r * 0.066, maxH: r * 0.26, offset: 9 },
    ];
    for (const c of clusters) {
      const mid = (c.n - 1) / 2;
      for (let i = 0; i < c.n; i++) {
        const env = 1 - (Math.abs(i - mid) / (mid + 1)) * 0.75;
        const band = this.smooth[(c.offset + i * 3) % 14];
        const h = Math.max(w, c.maxH * env * (0.12 + 0.05 * idle + band * 1.25));
        const bar = this.bars[c.offset + i];
        bar.set(c.x + (i - mid) * c.gap, c.y, Z_BARS, w, Math.min(h, c.maxH));
        bar.mat.uniforms.uOpacity.value = 0.55 + level * 0.35;
      }
    }

    // Three spark dashes outside the zero's upper right; they pop on the beat.
    const pop = reduced ? 0 : this.pulse;
    const angles = [1.2, 0.98, 0.76];
    for (let i = 0; i < 3; i++) {
      const a = angles[i];
      const len = R * (0.12 + (i === 1 ? 0.03 : 0)) * (1 + pop * 0.35 * level * 2);
      const dist = R * 1.2 + len * 0.5 + pop * R * 0.04;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const thick = Math.max(1.6, R * 0.028);
      this.sparks[i].set(x, y, Z_RING, thick, len, a - Math.PI / 2);
      this.sparks[i].mat.uniforms.uOpacity.value = 0.85;
    }
  }
}
