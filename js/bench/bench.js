'use strict';

/* play.html?new-lady: try a figure from outside the game without changing the game.
 * Drop a GLB on the page. It is read in this browser and sent nowhere; reload and the Queen
 * is back. play.html?new-lady=path/to/file.glb loads one from this site. */
(() => {
  const game = window.leadlight, { renderer } = game;
  const VIEWS = [
    ['face', 'Face', { dist: 0.62, look: 'eyes', fov: 26 }], ['side', 'Side of the face', { dist: 0.70, look: 'eyes', fov: 26, yaw: 1.45 }], ['half', 'To the waist', { dist: 1.50, look: 1.00, fov: 32, yaw: 0.45 }],
    ['whole', 'Whole figure', { dist: 3.10, look: 0.68, fov: 30, yaw: 0.25 }], ['back', 'From behind', { dist: 3.10, look: 0.68, fov: 30, yaw: Math.PI }], ['walk', 'Walking', { dist: 3.40, look: 0.68, fov: 32, yaw: 0.9 }],
    ['out', 'Out of the glass', {}],
  ];
  const COLOURS = [[1, 'Sapphire'], [2, 'Emerald'], [3, 'Cyan'], [4, 'Ruby'], [5, 'Violet'], [6, 'Gold'], [7, 'White']];
  let view = VIEWS[0], drag = { yaw: 0, pitch: 0.04, zoom: 1 }, colour = 1, candle = true, clock = 0, guest = null;

  const panel = document.createElement('section');
  panel.id = 'bench';
  panel.setAttribute('aria-label', 'Bench for a new lady');
  panel.innerHTML = `
    <header><h2>A new lady</h2><button type="button" data-do="play">Play with her</button></header>
    <p class="hint">Drop a GLB file anywhere on this page. It stays on this computer, and the game keeps the Queen until you decide.</p>
    <label class="pick">Choose a file<input type="file" accept=".glb,model/gltf-binary"></label>
    <p id="bench-says" role="status"></p>
    <div class="row" id="bench-views" role="group" aria-label="View">${VIEWS.map(([id, name]) => `<button type="button" data-view="${id}">${name}</button>`).join('')}</div>
    <div class="row">
      <label>Gown <select id="bench-colour">${COLOURS.map(([m, n]) => `<option value="${m}">${n}</option>`).join('')}</select></label>
      <label><input type="checkbox" id="bench-candle" checked> Candle near her</label>
      <button type="button" data-do="swap" aria-pressed="false">Compare with the Queen</button>
    </div>
    <div id="bench-her" hidden>
      <h3>What the file holds</h3><ul id="bench-report"></ul>
      <h3>What each part is</h3><div id="bench-parts"></div>
      <h3>Fit</h3>
      <label class="fit">Height of her eyes <output></output><input type="range" data-fit="eyes" min="0.7" max="0.99" step="0.005"></label>
      <label class="fit">Hip movement added to her walk <output></output><input type="range" data-fit="sway" min="0" max="1.2" step="0.05"></label>
      <label class="fit">Shades that count as gown <output></output><input type="range" data-fit="hue" min="0.3" max="2.5" step="0.05"></label>
      <div class="row"><button type="button" data-do="turn">Turn her a quarter</button><button type="button" data-do="copy">Copy these settings</button></div>
    </div>`;
  const stage = document.createElement('div');
  stage.id = 'bench-stage';
  document.body.append(stage, panel);
  const $ = q => panel.querySelector(q), say = words => { $('#bench-says').textContent = words; };

  /* Called by the main loop in place of the title: where she stands, and the camera */
  function step(state, dt) {
    clock += dt;
    const [id, , v] = view, hall = id === 'out' ? LEVELS[0] : INTRO_LEVEL;          // white light, to judge her fairly
    if (renderer.level !== hall) renderer.setLevel(hall);
    state.level = hall;
    state.color = state.checkpoint.mask = colour;
    state.t = 0.42; state.night = 0; state.perch = 0; state.inWindow = false; state.glassy = undefined; state.windowFill = 0; state.windowGlow = 0; state.moving = false;
    if (id === 'out') {
      state.color = hall.goal.mask;                        // there the window decides
      comeOut(state, clamp((clock % 12) / 6 - 0.05, 0, 1));
      const x = state.x - 8, y = state.perch;
      return { key: 'bench', cut: true, pos: [x + 0.7 + drag.yaw, y + 1.0, 3.6 * drag.zoom], look: [x, y + 0.66, 0], fov: 34, base: 0.9, lamp: candle ? [x + 1.2, y + 1.9, 1.6, 0, 1.6, 1.0, 0.55] : null };
    }
    const walking = id === 'walk';
    if (walking) {                                   // to and fro across the hall, in the game's own step
      const span = 7, s = (clock * 1.5) % (span * 2);
      state.moving = true; state.walkPhase += dt * 8.2 * 0.62;
      state.x = s < span ? 4.5 + s : 4.5 + span * 2 - s; state.y = 8.5; state.yaw = s < span ? Math.PI / 2 : -Math.PI / 2;
    } else { state.x = 8; state.y = 9.6; state.yaw = Math.PI; }                        // towards the window, in its soft light
    state.underLight = lightAt(state.level, state.x, state.y, state.t) || colour;
    const x = state.x - 8, z = state.y, a = (walking ? 0 : state.yaw) + (v.yaw || 0) + drag.yaw, d = v.dist * drag.zoom, y = v.look === 'eyes' ? EYE_HEIGHT - 0.03 : v.look;
    const pos = [x + Math.sin(a) * Math.cos(drag.pitch) * d, Math.max(0.12, y + Math.sin(drag.pitch) * d), z + Math.cos(a) * Math.cos(drag.pitch) * d];
    renderer.statue.gaze = id === 'face' || id === 'half' ? new THREE.Vector3(...pos) : null;
    const lamp = candle ? [x + Math.sin(a + 0.9) * 1.25, 1.75, z + Math.cos(a + 0.9) * 1.25, 0, 1.75, walking ? 1.12 : 1.45, 0.62] : null;
    // The panel covers the right of the picture: move the camera so that she stands in the middle of the rest
    const wide = innerWidth > innerHeight ? panel.offsetWidth / innerWidth * d * Math.tan(v.fov * Math.PI / 360) * innerWidth / innerHeight : 0, across = [Math.cos(a) * wide, 0, -Math.sin(a) * wide];
    return { key: 'bench', cut: true, pos: pos.map((n, i) => n + across[i]), look: [x + across[0], y, z + across[2]], fov: v.fov, base: 0.8, lamp, shade: !walking && id !== 'back' };
  }

  function choose(id) {
    view = VIEWS.find(v => v[0] === id);
    drag = { yaw: 0, pitch: 0.04, zoom: 1 }; clock = 0;
    panel.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === id));
  }

  function open() {
    game.setMode('bench');
    game.bench = step;
    document.body.classList.add('benching');
    choose(view[0]);
  }

  /* Build her again: after a new file, or a setting that changes how she is put together */
  function build() {
    const old = renderer.herWindow.made.guest;
    if (old) old.forEach(t => t.dispose());
    delete renderer.herWindow.made.guest; delete renderer.ladies.guest;
    renderer.herWindow.now = null;
    LADIES.guest = shared => new (GuestStatue3D.of(readGlb(guest.file), guest.fit))(shared);
    if (renderer.setLady('guest') !== 'guest') { renderer.setLady('queen'); say('She could not be built. The browser console says why.'); return false; }
    $('[data-do="swap"]').setAttribute('aria-pressed', false);
    return true;
  }

  async function take(file, name) {
    try {
      const { json } = readGlb(file), trouble = guestTrouble(json);
      if (trouble) return say(trouble);
      guest = { file, name, fit: { kinds: [], eyes: 0, turn: 0, sway: 0.5, hue: 1 } };
      say(`Building ${name}…`);
      await new Promise(done => setTimeout(done, 30));
      if (!build()) return undefined;
      for (let i = 0; i < 200 && !renderer.statue.painted; i++) await new Promise(done => setTimeout(done, 50));
      say(`${name} is here.`);
      return tell();
    } catch (e) {
      console.warn(e);
      return say(/GLB/.test(e.message) ? 'This is not a GLB file. Export as glTF Binary (.glb).' : `This file cannot be read: ${e.message}.`);
    }
  }

  function tell() {
    const her = renderer.ladies.guest, { fit } = guest, item = (tag, words, cls) => { const e = document.createElement(tag); e.textContent = words; if (cls) e.className = cls; return e; };
    $('#bench-her').hidden = false;
    $('#bench-report').replaceChildren(...her.report(guest.file.byteLength).map(([level, words]) => {
      const li = item('li', words, level);
      li.prepend(item('b', { good: 'Good', note: 'Note', bad: 'Fix' }[level]), ' ');
      return li;
    }));
    $('#bench-parts').replaceChildren(...her.parts.map((p, i) => {
      if (!p.used) return '';
      const row = item('label', `${p.name} `), pick = document.createElement('select');
      for (const [k, name] of Object.entries(GUEST_KINDS)) pick.add(new Option(name, k, false, k === p.kind));
      pick.onchange = () => { fit.kinds[i] = pick.value; if (build()) tell(); };
      row.append(pick);
      return row;
    }).filter(Boolean));
    panel.querySelectorAll('[data-fit]').forEach(r => { r.value = fit[r.dataset.fit]; r.parentElement.querySelector('output').textContent = Number(r.value).toFixed(2); });
  }

  const DO = {
    play() { game.bench = null; document.body.classList.remove('benching'); renderer.statue.gaze = null; game.showTitle(); },
    swap(b) { const queen = renderer.lady !== 'queen'; renderer.setLady(queen || !guest ? 'queen' : 'guest'); b.setAttribute('aria-pressed', queen); },
    turn() { guest.fit.turn = (guest.fit.turn + 90) % 360; if (build()) tell(); },
    copy() {
      const words = JSON.stringify({ file: guest.name, ...guest.fit, kinds: Object.fromEntries(renderer.ladies.guest.parts.map(p => [p.name, p.kind])) }, null, 2);
      navigator.clipboard.writeText(words).then(() => say('Settings copied. Send them along with the file.'), () => say(words));
    },
  };
  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && b.dataset.view) choose(b.dataset.view); else if (b && DO[b.dataset.do]) DO[b.dataset.do](b);
  });
  $('input[type="file"]').onchange = async e => { const f = e.target.files[0]; if (f) take(await f.arrayBuffer(), f.name); };
  $('#bench-colour').onchange = e => { colour = Number(e.target.value); };
  $('#bench-candle').onchange = e => { candle = e.target.checked; };
  panel.querySelectorAll('[data-fit]').forEach(r => {
    r.oninput = () => { r.parentElement.querySelector('output').textContent = Number(r.value).toFixed(2); guest.fit[r.dataset.fit] = Number(r.value); };
    r.onchange = () => { if (r.dataset.fit !== 'sway') build(); };
  });

  // Turn round her by dragging, come closer with the wheel
  stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); };
  stage.onpointermove = e => { if (stage.hasPointerCapture(e.pointerId)) { drag.yaw -= e.movementX * 0.008; drag.pitch = clamp(drag.pitch + e.movementY * 0.005, -0.5, 1.2); } };
  stage.addEventListener('wheel', e => { e.preventDefault(); drag.zoom = clamp(drag.zoom * Math.exp(e.deltaY * 0.001), 0.45, 2.2); }, { passive: false });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { open(); take(await f.arrayBuffer(), f.name); } });

  const back = document.createElement('button');
  back.id = 'bench-back'; back.type = 'button'; back.textContent = 'Back to the bench'; back.onclick = open;
  document.body.append(back);

  open();
  const path = new URLSearchParams(location.search).get('new-lady');
  if (path && new URL(path, location.href).origin === location.origin) fetch(path).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }).then(f => take(f, path.split('/').pop()), () => say(`Nothing found at ${path}.`));
})();
