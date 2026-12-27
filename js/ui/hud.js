'use strict';

const COLOUR_NAMES = { 1: 'sapphire', 2: 'emerald', 3: 'cyan', 4: 'ruby', 5: 'violet', 6: 'gold', 7: 'white' };

/* A colour chip carrying the same marks as the floor, so colour is never the only cue:
 * chevrons for red, dots for green, waves for blue, both marks for a mixture. */
function swatch(mask) {
  const [r, g, b] = PALETTE_RGB[mask].map(v => Math.round(v * 255));
  const ink = mask === 1 || mask === 4 || mask === 5 ? '#fff' : '#10131c';
  const both = (mask & 4 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 1 ? 1 : 0) > 1;
  const line = (d, y) => `<path d="${d}" transform="translate(0 ${y})" fill="none" stroke="${ink}" stroke-width="2"/>`;
  let marks = '';
  if (mask & 4) marks += line('M2 9 L6 4 L10 9 L14 4 L18 9', both ? -1 : 0) + (both ? '' : line('M2 9 L6 4 L10 9 L14 4 L18 9', 7));
  if (mask & 2) for (const [x, y] of both ? [[5, mask & 4 ? 15 : 5], [15, mask & 4 ? 15 : 5]] : [[5, 5], [15, 5], [10, 10], [5, 15], [15, 15]]) marks += `<circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/>`;
  if (mask & 1) marks += line('M1 6 Q5.5 1 10 6 T19 6', both ? 8 : 0) + (both ? '' : line('M1 6 Q5.5 1 10 6 T19 6', 8));
  return `<svg class="swatch" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="4" fill="rgb(${r},${g},${b})"/>${marks}</svg>`;
}

/* Everything the game says while she walks. One message at a time, in one place. */
class Hud {
  constructor({ onKiln, onRetry }) {
    this.name = document.getElementById('level-name');
    this.errand = document.getElementById('errand');
    this.note = document.getElementById('note');
    this.bar = document.getElementById('touch-bar');     // there only when a phone is held upright
    this.card = document.getElementById('level-card');
    this.buttons = document.getElementById('top-bar');
    this.noteKey = null;
    this.errandKey = null;
    this.flash = null;
    this.touch = window.matchMedia('(pointer: coarse)').matches;
    this.note.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      b.blur();
      if (b.dataset.do === 'kiln') onKiln();
      if (b.dataset.do === 'retry') onRetry();
    });
  }

  /* Why she broke: the light she stood in, or none */
  broke(light) { const n = COLOUR_NAMES[light]; this.say(n ? `${n[0].toUpperCase()}${n.slice(1)} light broke her` : 'Shadow broke her', 2.8); }
  say(text, seconds = 2.2) { this.flash = { text, until: performance.now() + seconds * 1000 }; }

  setNote(key, html, tone = '') {
    if (key === this.noteKey) return;
    this.noteKey = key;
    this.note.className = key ? `visible ${tone}` : '';
    if (key) this.note.innerHTML = html;           // keep the old words while it fades out
    this.note.inert = !key;
  }

  /* What she is, and what her own window needs her to be */
  setErrand(colour, goal) {
    const key = `${colour}>${goal}`;
    if (key === this.errandKey) return;
    this.errandKey = key;
    this.errand.innerHTML = colour === goal
      ? `<span>${swatch(goal)} She is ${COLOUR_NAMES[goal]}, as home needs</span>`
      : `<span>${swatch(colour)} She is ${COLOUR_NAMES[colour]}</span><span class="to" aria-hidden="true">→</span><span>${swatch(goal)} Home needs ${COLOUR_NAMES[goal]}</span>`;
  }

  /* at: where home is in the picture, from -1 to 1 each way; side: -1 or 1 when it lies beyond that edge */
  markHome(at, goal) {
    const m = this.mark || (this.mark = document.getElementById('home-mark'));
    m.classList.toggle('on', Boolean(at));
    if (!at) return;
    if (this.markOf !== goal) { this.markOf = goal; m.firstChild.innerHTML = swatch(goal); }
    const stage = m.parentElement.getBoundingClientRect(), x = (at.x * 0.5 + 0.5) * stage.width, y = (0.5 - at.y * 0.5) * stage.height;
    // Where the card or the buttons are in the way it hangs below the place and points up
    const under = !at.side && [this.card, this.buttons].some(el => {
      const r = el.getBoundingClientRect();
      return y - 56 < r.bottom - stage.top && x + 20 > r.left - stage.left && x - 20 < r.right - stage.left;
    });
    m.dataset.side = at.side < 0 ? 'left' : at.side > 0 ? 'right' : under ? 'under' : '';
    m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  keycap(key) { return this.touch ? '' : `<kbd>${key}</kbd>`; }

  update(view) {
    const { state, lost, waiting, teaching, replay, result, personal } = view;
    this.setErrand(state.color, state.level.goal.mask);
    if (this.flash && performance.now() > this.flash.until) this.flash = null;

    if (state.won) {
      if (!result) return this.setNote(null);
      const praise = { first: 'Home before dark', better: 'Her best walk yet', same: 'Home before dark' }[result.rank];
      return this.setNote('won', `<strong>${praise}</strong><span>${result.spare.toFixed(1)} seconds of light left${result.rank === 'same' ? ` · best ${result.best.toFixed(1)}` : ''}</span>`, 'good');
    }
    if (state.sunsetFailed) return this.setNote(null);
    if (replay) return this.setNote('replay', `<strong>The solver is walking</strong><button data-do="retry">${this.keycap('R')} Play it yourself</button>`);
    if (lost) return this.setNote('lost', `<strong>Too little light is left to get home</strong><button data-do="retry">${this.keycap('R')} Begin the day again</button>`, 'warn');

    const kiln = state.shatterTime > 0 ? null : state.level.kilns.find(k => k.mask !== state.color && Math.hypot(state.x - k.x, state.y - k.y) <= k.r);
    if (kiln) return this.setNote(`kiln${kiln.mask}`, `<button class="kiln" data-do="kiln">${this.keycap('Space')} ${swatch(kiln.mask)} Turn ${COLOUR_NAMES[kiln.mask]}</button>`);
    if (this.flash) return this.setNote(`say:${this.flash.text}`, `<span>${this.flash.text}</span>`);
    if (waiting || teaching) {
      const keys = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>';
      const walk = this.touch
        ? (!personal ? 'Drag anywhere to walk.' : this.bar.offsetHeight > 0 ? 'Drag below the picture to walk, on it to look.' : 'Left thumb walks, right thumb looks.')
        : (personal ? `${keys} to walk, mouse or <kbd>←</kbd><kbd>→</kbd> to look.` : `${keys} or arrow keys to walk.`);
      const story = waiting && state.level.tale ? `<em>${state.level.tale}</em>` : '';
      return this.setNote(`${waiting ? 'teach' : 'taught'}${state.level.id}${personal}`, `${story}<strong>${state.level.teach}</strong><span>${walk}${personal && state.level.id === '01-lauds' ? ' The small window shows the way home.' : ''}${waiting ? ' The sun waits for your first step.' : ''}</span>`);
    }
    this.setNote(null);
  }
}
