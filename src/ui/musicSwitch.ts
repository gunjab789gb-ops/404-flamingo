import type { MusicController } from '../state/musicController';

export interface SwitchElements {
  button: HTMLButtonElement;
  state: HTMLElement;
  hint: HTMLElement;
  status: HTMLElement;
  home?: HTMLElement;
}

/** Binds the accessible HTML switch to the controller. */
export function bindMusicSwitch(controller: MusicController, el: SwitchElements): { press(): void } {
  let hintTimer = 0;
  let hasPlayed = false;
  let offCount = 0;

  const render = () => {
    const on = controller.playing;
    if (on) hasPlayed = true;
    // Before the first play the switch gently blinks to invite a click.
    el.button.classList.toggle('is-inviting', !hasPlayed);
    // While playing, until the second mute (when the home button takes over), it blinks to invite switching off.
    el.button.classList.toggle('is-prompting-off', on && offCount < 2 && !controller.reaching);
    el.button.setAttribute('aria-checked', String(on));
    el.button.classList.toggle('is-reaching', controller.reaching);
    // While playing, the label invites the visitor to switch it off (and meet the flamingo).
    el.state.textContent = on ? 'Turn me off' : 'Music off';
  };

  const announce = (msg: string) => {
    el.status.textContent = '';
    // re-set on next frame so repeated identical messages are announced
    requestAnimationFrame(() => (el.status.textContent = msg));
  };

  const showHint = (msg: string, ms = 4000) => {
    el.hint.textContent = msg;
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (el.hint.textContent = ''), ms);
  };

  controller.on((e) => {
    render();
    switch (e.type) {
      case 'started':
        if (e.by === 'flamingo') announce('The flamingo turned the music back on.');
        else announce('Music on');
        break;
      case 'stopped':
        // After the visitor has turned the music off twice, the home button glows.
        if (++offCount >= 2) el.home?.classList.add('is-glowing');
        announce(e.willReach ? 'Music off. The flamingo is reaching for the switch.' : 'Music off');
        break;
      case 'reachCancelled':
        announce('Okay. The music stays off.');
        break;
      case 'error':
        showHint(e.message);
        announce(e.message);
        break;
    }
  });

  el.button.addEventListener('click', () => void controller.userToggle());

  render();

  return {
    /** Brief visual press feedback when the beak touches the switch. */
    press() {
      el.button.classList.add('is-pressed');
      window.setTimeout(() => el.button.classList.remove('is-pressed'), 160);
    },
  };
}
