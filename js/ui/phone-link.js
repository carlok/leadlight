'use strict';

/* The game's side of phone.html: what it is told about the screen, and what it asks for.
 * Outside a phone nothing here does anything. */
const PhoneLink = {
  inside: window.parent !== window,
  way: 'sideways', full: false,
  onChange() {},

  ask(what) { if (this.inside) window.parent.postMessage({ leadlight: what }, '*'); },

  start() {
    if (!this.inside) return;
    window.addEventListener('message', e => {
      if (e.source !== window.parent || !e.data || !e.data.leadlight) return;
      const { way, full, edges } = e.data.leadlight;
      if (Array.isArray(edges)) ['top', 'right', 'bottom', 'left'].forEach((side, i) => document.documentElement.style.setProperty(`--safe-${side}`, `${parseFloat(edges[i]) || 0}px`));
      this.way = way === 'upright' ? 'upright' : 'sideways';
      this.full = Boolean(full);
      this.onChange();
    });
    this.ask({ ready: true });
  },
};

/* A phone rather than a tablet or a laptop with a touch screen */
const ON_PHONE = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
