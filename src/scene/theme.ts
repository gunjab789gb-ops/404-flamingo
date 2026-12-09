import * as THREE from 'three';

export interface SceneTheme {
  ring: THREE.Color;
  worldCenter: THREE.Color;
  worldEdge: THREE.Color;
  worldGlow: THREE.Color;
  worldBeat: THREE.Color;
  bars: THREE.Color;
  key: number;
  fill: number;
  rim: THREE.Color;
  rimStrength: number;
  shadow: THREE.Color;
  shadowOpacity: number;
}

/** Reads the shared CSS design tokens (src/styles/tokens.css). */
export function readTheme(): SceneTheme {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  const c = (name: string) => new THREE.Color().setStyle(v(name) || '#ff00ff');
  const n = (name: string, d: number) => {
    const x = parseFloat(v(name));
    return Number.isFinite(x) ? x : d;
  };
  return {
    ring: c('--ink'),
    worldCenter: c('--world-center'),
    worldEdge: c('--world-edge'),
    worldGlow: c('--world-glow'),
    worldBeat: c('--world-beat'),
    bars: c('--world-bars'),
    key: n('--scene-key', 2),
    fill: n('--scene-fill', 1),
    rim: c('--scene-rim'),
    rimStrength: n('--scene-rim-strength', 0.3),
    shadow: c('--scene-shadow'),
    shadowOpacity: n('--scene-shadow-opacity', 0.12),
  };
}
