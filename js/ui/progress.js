'use strict';

/* Settings and finished hours, kept in this browser only. Storage can be blocked
 * (private windows, some file:// setups); the game then simply forgets. */
const Progress = {
  KEY: 'leadlight.v1',
  data: { settings: {}, last: null, spare: {} },

  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.KEY));
      if (saved && typeof saved === 'object') {
        this.data = {
          settings: saved.settings || {},
          last: LEVELS.some(l => l.id === saved.last) ? saved.last : null,
          spare: saved.spare || {},
        };
      }
    } catch { /* keep the defaults */ }
    return this.data;
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch { /* play on without saving */ }
  },

  set(name, value) { this.data.settings[name] = value; this.save(); },
  reached(id) { this.data.last = id; this.save(); },
  done(id) { return this.data.spare[id] !== undefined; },

  /* Best seconds of light left, kept as a share of the day so sun paces compare fairly */
  best(id, dayDuration) { return this.done(id) ? this.data.spare[id] * dayDuration : null; },
  finish(id, share) {
    const before = this.data.spare[id];
    if (before === undefined || share > before) { this.data.spare[id] = share; this.save(); }
    return before === undefined ? 'first' : share > before + 0.002 ? 'better' : 'same';
  },
};
