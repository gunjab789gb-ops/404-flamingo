import '@fontsource-variable/figtree';
import './styles/tokens.css';
import './styles/main.css';
import { SynthLoop } from './audio/synthLoop';
import { MusicController } from './state/musicController';
import { bindMusicSwitch } from './ui/musicSwitch';
import { Stage } from './scene/stage';

const params = new URLSearchParams(location.search);
const theme = params.get('theme');
const savedTheme = (() => { try { return localStorage.getItem('theme'); } catch { return null; } })();
const initialTheme = theme ?? savedTheme;
if (initialTheme === 'light' || initialTheme === 'dark') document.documentElement.dataset.theme = initialTheme;
const debug = params.has('debug');

const $ = <T extends Element>(sel: string) => document.querySelector(sel) as T;

// Home link target: configurable at build time, defaults to the site root.
const home = $<HTMLAnchorElement>('#home-link');
home.href = import.meta.env.VITE_HOME_URL || '/';
// Approved layout (style B): home button under the music switch. ?home=top shows the old top-right layout.
if (params.get('home') !== 'top') {
  home.classList.add('is-below');
  $('#music-hint').after(home);
  // Match the music switch's width (it changes with font size and viewport).
  const sw = $<HTMLElement>('#music-switch');
  new ResizeObserver(() => (home.style.width = sw.offsetWidth + 'px')).observe(sw);
}

// Light/dark toggle (top right). Follows the system until the visitor chooses; the choice is remembered.
const themeBtn = $<HTMLButtonElement>('#theme-toggle');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme ?? (darkQuery.matches ? 'dark' : 'light')) === 'dark';
const renderThemeBtn = () => {
  const dark = isDark();
  themeBtn.classList.toggle('is-dark', dark);
  themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
};
themeBtn.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage unavailable */ }
  renderThemeBtn();
  window.dispatchEvent(new Event('themechange'));
});
darkQuery.addEventListener('change', renderThemeBtn);
renderThemeBtn();

const engine = new SynthLoop();
const controller = new MusicController(engine);
const ui = bindMusicSwitch(controller, {
  button: $('#music-switch'),
  state: $('#music-state'),
  hint: $('#music-hint'),
  status: $('#status'),
  home,
});

const webglAvailable = (() => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
})();

let stage: Stage | null = null;
try {
  if (!webglAvailable) throw new Error('WebGL is not available');
  stage = new Stage(
    $('#scene'),
    {
      zero: $('#zero'),
      title: $('#title'),
      lede: $('#lede'),
      button: $('#music-switch'),
      knob: $('#music-knob'),
    },
    controller,
    engine,
    { debug, onPress: ui.press, orbits: $('.orbits') },
  );
  document.documentElement.classList.add('webgl');
} catch (err) {
  console.warn('[404] WebGL unavailable, showing static fallback.', err);
  document.documentElement.classList.add('no-webgl');
}

document.addEventListener('visibilitychange', () => engine.pauseForVisibility(document.hidden));
// Leaving the page: stop audio and invalidate any pending flamingo reaction.
window.addEventListener('pagehide', (e) => {
  controller.shutdown();
  if (!e.persisted) stage?.dispose();
});

if (debug) {
  Object.assign(window, { __flamingo: { controller, engine, get stage() { return stage; } } });
}
