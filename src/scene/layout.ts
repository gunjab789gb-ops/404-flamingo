/**
 * Live DOM measurement → scene coordinates.
 * The orthographic camera maps 1 world unit to 1 CSS px; world y = -viewport y.
 */

/** Ring stroke as a fraction of the zero's outer radius (matches .zero border in CSS). */
export const RING_RATIO = 0.1;

export interface Rect {
  left: number;
  right: number;
  top: number; // world y (larger = higher)
  bottom: number;
}

export interface Layout {
  vw: number;
  vh: number;
  cx: number;
  cy: number;
  outerR: number;
  innerR: number;
  /** character unit: 1u = innerR / 50 */
  u: number;
  knob: { x: number; y: number; r: number };
  copy: Rect[];
  switchRect: Rect;
}

export interface LayoutElements {
  zero: HTMLElement;
  title: HTMLElement;
  lede: HTMLElement;
  button: HTMLElement;
  knob: HTMLElement;
}

const toRect = (r: DOMRect): Rect => ({ left: r.left, right: r.right, top: -r.top, bottom: -r.bottom });

export function measure(els: LayoutElements, vw: number, vh: number): Layout {
  const z = els.zero.getBoundingClientRect();
  const outerR = z.width / 2;
  const innerR = outerR * (1 - RING_RATIO);
  const k = els.knob.getBoundingClientRect();
  return {
    vw,
    vh,
    cx: z.left + z.width / 2,
    cy: -(z.top + z.height / 2),
    outerR,
    innerR,
    u: innerR / 50,
    knob: { x: k.left + k.width / 2, y: -(k.top + k.height / 2), r: k.width / 2 },
    copy: [toRect(els.title.getBoundingClientRect()), toRect(els.lede.getBoundingClientRect())],
    switchRect: toRect(els.button.getBoundingClientRect()),
  };
}
