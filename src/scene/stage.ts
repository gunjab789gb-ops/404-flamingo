import * as THREE from 'three';
import { measure, type LayoutElements } from './layout';
import { readTheme } from './theme';
import { ZeroWorld } from './world';
import { Flamingo } from './flamingo/flamingo';
import type { MusicController } from '../state/musicController';
import type { SynthLoop } from '../audio/synthLoop';

export interface StageOptions {
  debug: boolean;
  onPress: () => void;
  orbits: SVGElement | null;
}

/** Owns the WebGL renderer, the zero world and the flamingo; runs the frame loop. */
export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 3000);
  private world = new ZeroWorld();
  readonly flamingo = new Flamingo();
  private hemi = new THREE.HemisphereLight('#fff3ee', '#2b4a4e', 1);
  private key = new THREE.DirectionalLight('#ffffff', 2);
  private w = 0;
  private h = 0;
  private last = performance.now();
  private start = performance.now();
  private raf = 0;
  private pointer: THREE.Vector2 | null = null;
  private pointerAt = -1e9;
  private reduced: MediaQueryList;
  private orbitScale = 1;
  private debugLine: THREE.Line | null = null;
  private debugDot: THREE.Mesh | null = null;
  frameTimes: number[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private els: LayoutElements,
    private controller: MusicController,
    private engine: SynthLoop,
    private opts: StageOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!this.renderer.getContext()) throw new Error('WebGL unavailable');
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.camera.position.z = 1000;

    this.key.position.set(-0.45, 0.75, 1);
    this.scene.add(this.hemi, this.key, this.world.group, this.flamingo.group);

    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.applyTheme();
    window.addEventListener('themechange', () => requestAnimationFrame(() => this.applyTheme()));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => requestAnimationFrame(() => this.applyTheme()));

    this.flamingo.onContact = (token) => this.controller.flamingoContact(token);
    this.flamingo.onPress = opts.onPress;
    this.controller.on((e) => this.flamingo.handle(e));

    window.addEventListener('pointermove', (e) => {
      this.pointer = new THREE.Vector2(e.clientX, -e.clientY);
      this.pointerAt = performance.now();
    }, { passive: true });

    if (opts.debug) {
      this.debugLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#00c2ff' }));
      this.debugDot = new THREE.Mesh(new THREE.CircleGeometry(3, 16), new THREE.MeshBasicMaterial({ color: '#00ff88' }));
      this.debugLine.frustumCulled = false;
      this.scene.add(this.debugLine, this.debugDot);
    }

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.raf = requestAnimationFrame(this.tick);
  }

  applyTheme() {
    const t = readTheme();
    this.world.setTheme(t);
    this.flamingo.setTheme(t);
    this.key.intensity = t.key;
    this.hemi.intensity = t.fill;
  }

  private resize() {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.left = 0;
    this.camera.right = this.w;
    this.camera.top = 0;
    this.camera.bottom = -this.h;
    this.camera.updateProjectionMatrix();
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.canvas.clientWidth !== this.w || this.canvas.clientHeight !== this.h) this.resize();

    const layout = measure(this.els, this.w, this.h);
    const beat = this.engine.getBeat();
    const levels = this.engine.getLevels();
    const reduced = this.reduced.matches;
    const time = (now - this.start) / 1000;

    this.flamingo.update({
      dt,
      time,
      layout,
      beat,
      level: levels.level,
      reducedMotion: reduced,
      pointer: this.pointer,
      pointerAge: (now - this.pointerAt) / 1000,
    });
    this.world.update(layout, dt, time, beat, levels.bands, levels.level, reduced, this.flamingo.head.group.position);

    if (this.opts.orbits) {
      const s = 1 + (reduced ? 0 : levels.level * 0.012);
      if (Math.abs(s - this.orbitScale) > 0.0005) {
        this.orbitScale = s;
        this.opts.orbits.style.transform = `scale(${s.toFixed(4)})`;
      }
    }

    if (this.debugLine && this.debugDot) {
      const pts = this.flamingo.debug.route;
      if (pts.length) (this.debugLine.geometry as THREE.BufferGeometry).setFromPoints(pts.map((p) => new THREE.Vector3(p.x, p.y, 90)));
      this.debugDot.position.set(this.flamingo.debug.contactPoint.x, this.flamingo.debug.contactPoint.y, 95);
    }

    this.renderer.render(this.scene, this.camera);
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 240) this.frameTimes.shift();
    this.raf = requestAnimationFrame(this.tick);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }
}
