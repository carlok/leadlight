'use strict';

/* =========================================================================
 * 4. MEDIEVAL HARP SOUNDTRACK (6/8, D DORIAN, PURE WEB AUDIO)
 *
 * An original tune in the shape of an estampie, the medieval dance form: every
 * strain is played twice, first with an "open" ending that hangs on E, then
 * with a "closed" one that comes home to D. A plucked harp carries it over a
 * D-A drone; a recorder and a frame drum join in on later passes.
 * ========================================================================= */
const TUNE = (() => {
  // One token per quaver: a note starts, "-" lets it ring
  const A = 'D5 - E5 F5 - E5 | D5 - C5 A4 - - | B4 - C5 D5 - B4 | A4 - - - - - | D5 - E5 F5 - G5 | A5 - G5 F5 - E5';
  const B = 'A5 - A5 G5 - F5 | G5 - E5 C5 - - | F5 - F5 E5 - D5 | E5 - C5 A4 - - | A4 - B4 C5 - D5 | E5 - F5 G5 - E5';
  const open = 'F5 E5 D5 C5 - D5 | E5 - - - - -', closed = 'F5 E5 D5 E5 - C5 | D5 - - - - -';
  const semitone = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = n => semitone[n[0]] + 12 * (Number(n[1]) + 1);
  const notes = [A, open, A, closed, B, open, B, closed].join(' | ').split(' ').filter(t => t !== '|').map(t => (t === '-' ? 0 : midi(t)));
  // Bass of each bar; the harp breaks it into bare fifths and octaves, no thirds
  const D = 38, F = 41, G = 43, a = 45, C = 48;
  const strainA = [D, D, G, a, D, F, D], strainB = [F, C, D, a, a, C, D];
  const bass = [...strainA, a, ...strainA, D, ...strainB, a, ...strainB, D];
  return { notes, bass, bars: bass.length };
})();

const BAND_LEVEL = 2.0;   // all instruments together, before the master volume

class Soundtrack {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.masterConnected = false;
    this.reverb = null;
    this.revGain = null;
    this.noiseBuf = null;
    this.muted = false;
    this.volume = { music: 1, effects: 1 };
    this.buses = null;
    this.timer = null;
    this.nextNoteTime = 0;
    this.step = 0;                 // quavers since the start; three passes, then round again
    this.quaver = 60 / (58 * 3);   // 58 dotted crotchets a minute
    this.lightMask = 7;
    this.activeSources = new Set();
    this.strings = new Map();      // rendered harp strings, by MIDI note
    this.onChange = () => {};      // the browser let the sound in, or held it back
  }

  get playing() { return Boolean(this.ctx) && this.ctx.state === 'running' && !this.muted; }

  midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  trackSource(node) {
    this.activeSources.add(node);
    node.onended = () => {
      this.activeSources.delete(node);
      try { node.disconnect(); } catch {}
    };
  }

  startScheduler() {
    if (this.timer || this.muted || !this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.schedule(), 40);
  }

  stopScheduler() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  init() {
    if (this.muted) return;
    if (this.ctx) {
      if (!this.masterConnected && this.master) {
        this.master.connect(this.ctx.destination);
        this.masterConnected = true;
      }
      const now = this.ctx.currentTime;
      if (this.master) {
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(0.42, now);
      }
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.startScheduler();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.ctx.onstatechange = () => this.onChange();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.ctx.destination);
    this.masterConnected = true;

    // Algorithmic cathedral stone reverb impulse (2.6s warm tail)
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 2.6);
    const ir = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 2.7);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.74 + raw * 0.26;
        d[i] = lp;
      }
    }
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = ir;
    this.revGain = this.ctx.createGain();
    this.revGain.gain.value = 0.46;
    this.reverb.connect(this.revGain);
    this.revGain.connect(this.master);

    // Music and effects each have their own volume, for the dry sound and its echo
    const bus = level => {
      const dry = this.ctx.createGain(), wet = this.ctx.createGain();
      dry.gain.value = wet.gain.value = level;
      dry.connect(this.master); wet.connect(this.reverb);
      return { dry, wet };
    };
    this.buses = { music: bus(this.volume.music), effects: bus(this.volume.effects) };
    this.out = this.buses.effects;

    // Shared noise buffer for brushed percussion
    const nLen = Math.floor(sr * 0.5);
    this.noiseBuf = this.ctx.createBuffer(1, nLen, sr);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;

    this.startScheduler();
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (m) {
      // Immediately halt scheduler, kill all active nodes, disconnect master, and suspend context
      this.stopScheduler();
      for (const node of this.activeSources) {
        try { node.stop(0); } catch {}
        try { node.disconnect(); } catch {}
      }
      this.activeSources.clear();
      if (this.master) {
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(0, now);
        this.master.gain.value = 0;
        if (this.masterConnected) {
          try { this.master.disconnect(); } catch {}
          this.masterConnected = false;
        }
      }
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.master && !this.masterConnected) {
        this.master.connect(this.ctx.destination);
        this.masterConnected = true;
      }
      if (this.master) {
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(0.42, now);
      }
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.startScheduler();
    }
  }

  /* name is 'music' or 'effects', level 0 to 1 */
  setVolume(name, level) {
    this.volume[name] = level;
    if (!this.buses) return;
    for (const g of Object.values(this.buses[name])) g.gain.setTargetAtTime(level, this.ctx.currentTime, 0.03);
  }

  setLightMask(mask) {
    this.lightMask = mask;
  }

  schedule() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    // Prevent speed-up catch-up bursts after tab switches or pauses
    if (this.nextNoteTime < this.ctx.currentTime - 0.16) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    let guard = 0;
    while (this.nextNoteTime < this.ctx.currentTime + 0.14 && guard++ < 4) {
      this.triggerStep(this.step, this.nextNoteTime);
      this.nextNoteTime += this.quaver;
      this.step = (this.step + 1) % (TUNE.bars * 6 * 3);
    }
  }

  triggerStep(step, time) {
    this.out = this.buses.music;
    const perPass = TUNE.bars * 6;
    const pass = Math.floor(step / perPass), at = step % perPass;
    const bar = Math.floor(at / 6), beat = at % 6, second = bar >= 16;
    const bass = TUNE.bass[bar], sway = Math.sin(step * 2.4) * 0.006;   // a player, not a clock

    if (beat === 0 && bar % 2 === 0) this.playDrone(time, this.quaver * 12);

    // Tune on the harp, leaning on the two beats of the bar
    const note = TUNE.notes[at];
    if (note) {
      const vel = (beat === 0 ? 0.40 : beat === 3 ? 0.34 : 0.27) * (pass === 1 && second ? 0.75 : 1);
      // On the last pass long notes get a quick upper-neighbour ornament
      const held = TUNE.notes[(at + 1) % perPass] === 0;
      if (pass === 2 && beat === 0 && held && bar % 2 === 0) {
        this.playHarp(note, time, vel * 0.7);
        this.playHarp(note + (note % 12 === 4 || note % 12 === 11 ? 1 : 2), time + 0.075, vel * 0.55);
        this.playHarp(note, time + 0.150, vel);
      } else {
        this.playHarp(note, time + Math.max(0, sway), vel);
      }
    }

    // Broken fifths and octaves underneath
    const figure = pass === 0 ? { 0: 0, 3: 7 } : { 0: 0, 2: 7, 3: 12, 5: 7 };
    if (figure[beat] !== undefined) this.playHarp(bass + figure[beat], time + 0.004, beat === 0 ? 0.30 : 0.18);

    // Recorder over the second strain, then through the whole last pass's repeats
    const recorder = (pass === 1 && second) || (pass === 2 && Math.floor(bar / 8) % 2 === 1);
    if (recorder && note) {
      let len = 1;
      while (len < 6 && at + len < perPass && TUNE.notes[at + len] === 0) len++;
      this.playRecorder(note, time, len * this.quaver * 0.94, 0.050);
    }

    if (pass > 0) {
      if (beat === 0) this.playFrameDrum(time, 0.17);
      if (beat === 3) this.playFrameDrum(time, 0.09);
      if (beat === 5 && bar % 2 === 1) this.playFrameDrum(time, 0.055);
    }

    // A high glint on the harp while she walks in coloured light
    if (beat === 4 && this.lightMask > 0 && this.lightMask < 7) {
      this.playHarp((this.lightMask & 4) ? 86 : (this.lightMask & 2) ? 81 : 74, time, 0.07);
    }
    this.out = this.buses.effects;
  }

  /* A gut string: a filtered burst of noise circulating in a tuned delay line
   * (Karplus-Strong). Rendered once per note, then played back from memory. */
  harpString(midi) {
    if (this.strings.has(midi)) return this.strings.get(midi);
    const sr = this.ctx.sampleRate, f = this.midiToFreq(midi), n = Math.floor(sr * 3.4);
    const buf = this.ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
    const soft = clamp(0.5 - (midi - 50) * 0.006, 0.22, 0.5);          // brightness lost per trip
    const keep = Math.pow(0.001, 1 / (f * clamp(5.2 - (midi - 38) * 0.05, 2.2, 5.2)));
    const period = sr / f - soft;
    const N = Math.floor(period - 0.2), frac = period - N, tune = (1 - frac) / (1 + frac);
    let seed = midi * 7919 + 1;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
    const line = new Float32Array(N), raw = new Float32Array(N);
    let lp = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += (noise() - lp) * 0.42; raw[i] = lp; }      // fingertip, not a plectrum
    const pluck = Math.max(1, Math.floor(N * 0.38));                             // plucked near the middle
    for (let i = 0; i < N; i++) { line[i] = raw[i] - 0.85 * raw[(i + N - pluck) % N]; mean += line[i] / N; }
    for (let i = 0; i < N; i++) line[i] -= mean;
    let p = 0, last = 0, apIn = 0, apOut = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      const x = line[p];
      const damped = keep * ((1 - soft) * x + soft * last);
      last = x;
      const y = tune * damped + apIn - tune * apOut;                             // fractional delay
      apIn = damped; apOut = y;
      line[p] = y;
      if (++p === N) p = 0;
      out[i] = x * Math.min(1, i / (sr * 0.0025));
      peak = Math.max(peak, Math.abs(out[i]));
    }
    const tail = Math.floor(sr * 0.25);
    for (let i = 0; i < n; i++) out[i] *= (1 / peak) * Math.min(1, (n - i) / tail);
    this.strings.set(midi, buf);
    return buf;
  }

  playHarp(midi, time, vel) {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.harpString(midi);
    const body = ctx.createBiquadFilter();                                       // the soundbox
    body.type = 'peaking'; body.frequency.value = 240; body.Q.value = 0.8; body.gain.value = 4;
    const g = ctx.createGain();
    g.gain.value = vel * BAND_LEVEL;
    src.connect(body); body.connect(g);
    // Low strings sit to the left, high ones to the right
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp((midi - 62) / 60, -0.4, 0.4);
      g.connect(pan); pan.connect(this.out.dry); pan.connect(this.out.wet);
    } else {
      g.connect(this.out.dry); g.connect(this.out.wet);
    }
    this.trackSource(src);
    src.start(time);
  }

  /* Bowed open strings, D and A, swelling slowly like a vielle */
  playDrone(time, dur, level = 0.034) {
    if (this.muted || !this.ctx) return;
    level *= BAND_LEVEL;
    const ctx = this.ctx;
    const bus = ctx.createGain(), filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.Q.value = 0.6;
    filt.frequency.setValueAtTime(520, time);
    filt.frequency.linearRampToValueAtTime(900, time + dur * 0.5);
    filt.frequency.linearRampToValueAtTime(520, time + dur);
    bus.gain.setValueAtTime(0, time);
    bus.gain.linearRampToValueAtTime(level, time + 0.7);
    bus.gain.setValueAtTime(level, time + dur);
    bus.gain.linearRampToValueAtTime(0, time + dur + 0.7);
    bus.connect(filt); filt.connect(this.out.dry); filt.connect(this.out.wet);
    for (const [m, detune, amp] of [[50, -3, 1], [50, 4, 0.7], [57, 2, 0.75]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = this.midiToFreq(m);
      o.detune.value = detune;
      g.gain.value = amp;
      o.connect(g); g.connect(bus);
      this.trackSource(o);
      o.start(time); o.stop(time + dur + 0.75);
    }
  }

  playRecorder(midi, time, dur, vel) {
    if (this.muted || !this.ctx) return;
    vel *= BAND_LEVEL;
    const ctx = this.ctx, f = this.midiToFreq(midi), g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vel, time + 0.055);
    g.gain.setValueAtTime(vel, time + Math.max(0.06, dur - 0.06));
    g.gain.linearRampToValueAtTime(0, time + dur);
    g.connect(this.out.dry); g.connect(this.out.wet);
    const vibrato = ctx.createOscillator(), depth = ctx.createGain();
    vibrato.frequency.value = 4.8;
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(f * 0.004, time + 0.5);
    vibrato.connect(depth);
    for (const [ratio, amp] of [[1, 1], [2, 0.10], [3, 0.14]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.frequency.value = f * ratio;
      a.gain.value = amp;
      depth.connect(o.frequency);
      o.connect(a); a.connect(g);
      this.trackSource(o);
      o.start(time); o.stop(time + dur + 0.02);
    }
    const breath = ctx.createBufferSource(), band = ctx.createBiquadFilter(), b = ctx.createGain();
    breath.buffer = this.noiseBuf; breath.loop = true;
    band.type = 'bandpass'; band.frequency.value = f * 2; band.Q.value = 1.2;
    b.gain.value = 0.07;
    breath.connect(band); band.connect(b); b.connect(g);
    for (const n of [vibrato, breath]) { this.trackSource(n); n.start(time); n.stop(time + dur + 0.02); }
  }

  playFrameDrum(time, vel) {
    if (this.muted || !this.ctx) return;
    vel *= BAND_LEVEL;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(128, time);
    o.frequency.exponentialRampToValueAtTime(74, time + 0.10);
    g.gain.setValueAtTime(vel, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);
    o.connect(g); g.connect(this.out.dry); g.connect(this.out.wet);
    this.trackSource(o);
    o.start(time); o.stop(time + 0.44);
    const skin = ctx.createBufferSource(), band = ctx.createBiquadFilter(), k = ctx.createGain();
    skin.buffer = this.noiseBuf;
    band.type = 'lowpass'; band.frequency.value = 900;
    k.gain.setValueAtTime(vel * 0.35, time);
    k.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    skin.connect(band); band.connect(k); k.connect(this.out.dry);
    this.trackSource(skin);
    skin.start(time); skin.stop(time + 0.06);
  }

  playCrack(heavy = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = heavy ? 6 : 2;
    for (let i = 0; i < n; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const sf = (heavy ? 1500 : 2300) + Math.random() * 1900;
      osc.frequency.setValueAtTime(sf, now + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(340 + Math.random() * 420, now + i * 0.025 + 0.13);
      g.gain.setValueAtTime(heavy ? 0.16 : 0.07, now + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.025 + 0.15);
      osc.connect(g); g.connect(this.out.dry); g.connect(this.out.wet);
      this.trackSource(osc);
      osc.start(now + i * 0.025);
      osc.stop(now + i * 0.025 + 0.17);
    }
  }

  /* A run of harp notes, [midi, seconds from now] */
  pluck(run, vel) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    run.forEach(([m, at]) => this.playHarp(m, now + at, vel));
  }

  playKiln() { this.pluck([62, 69, 74, 81].map((m, i) => [m, i * 0.055]), 0.34); }

  playSunset() { this.pluck([74, 69, 65, 62, 57, 50].map((m, i) => [m, i * 0.17]), 0.34); }

  playJump() { this.pluck([74, 77, 81, 86].map((m, i) => [m, i * 0.05]), 0.30); }

  playWin() {
    if (!this.ctx || this.muted) return;
    // A glissando up the strings, settling on the open chord of D
    const scale = [50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81];
    this.pluck(scale.map((m, i) => [m, i * 0.042]), 0.20);
    this.pluck([38, 50, 57, 62, 69, 74, 86].map((m, i) => [m, 0.92 + i * 0.03]), 0.36);
    this.playDrone(this.ctx.currentTime + 0.5, 2.6, 0.06);
  }
}
