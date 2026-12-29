'use strict';

/* Let the title be painted before the heavy work begins */
window.addEventListener('load', () => requestAnimationFrame(() => setTimeout(() => {
  const giveUp = why => { document.body.innerHTML = `<main class="load-error"><h1>Leadlight</h1><p>${why}</p><p><a href="index.html">Back to the front page</a></p></main>`; };
  if (typeof THREE === 'undefined') return giveUp('Three.js, the library that draws the hall, did not load. Check your connection and reload.');
  try { bootLeadlight(); }
  catch (e) {
    console.error(e);
    giveUp(/webgl/i.test(String(e)) ? 'The hall is drawn with WebGL, and this browser has it switched off or does not have it.' : 'Something broke while the hall was being built. Reloading may help.');
  }
}, 0)));

function bootLeadlight() {

  /* =========================================================================
   * 8. BOOTSTRAP, CUTSCENES (INTRO, FAIL BREAK, ENDING) & MAIN LOOP
   * ========================================================================= */
  const params = new URLSearchParams(window.location.search);
  const appEl = document.getElementById('app');
  const canvas = document.getElementById('gl');
  const touchBarEl = document.getElementById('touch-bar');
  const sunArcSvg = document.getElementById('sun-arc');
  const sunTrack = document.getElementById('sun-track');
  const sunOrb = document.getElementById('sun-orb');
  const sunGlow = document.getElementById('sun-glow');
  const titleOverlay = document.getElementById('title-overlay');
  const debugHud = document.getElementById('debug-hud');

  const saved = Progress.load().settings;
  // Until something else is chosen: close behind her, and a shorter day on a phone
  const FIRST = { view: 'behind', dayDuration: ON_PHONE ? 21 : 28 };
  const opts = {
    dayDuration: [36, 28, 21].includes(saved.dayDuration) ? saved.dayDuration : FIRST.dayDuration,
    boldMotifs: Boolean(saved.boldMotifs),
    reducedMotion: saved.reducedMotion !== undefined
      ? saved.reducedMotion : Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
    debug: params.get('debug') === '1',
    muted: Boolean(saved.muted),
    look: clamp(Number(saved.look) || 1, 0.4, 2.2),
    quality: ['auto', 'high', 'low'].includes(saved.quality) ? saved.quality : 'auto',
  };
  const level01 = v => (typeof v === 'number' ? clamp(v, 0, 1) : 1);

  const optSunPace = document.getElementById('opt-sun-pace');
  const optBold = document.getElementById('opt-bold-motifs');
  const optReduced = document.getElementById('opt-reduced-motion');
  const optDebug = document.getElementById('opt-debug');
  const btnMute = document.getElementById('btn-mute');
  const btnCam = document.getElementById('btn-cam');
  const secretBrickBtn = document.getElementById('secret-brick');
  const btnMenu = document.getElementById('btn-menu');
  const btnSound = document.getElementById('btn-sound');
  const taleTime = document.getElementById('tale-time');
  const cutsceneUI = document.getElementById('cutscene-ui');
  const cutsceneCaption = document.getElementById('cutscene-caption');
  const endingCredits = document.getElementById('ending-credits');
  const btnSkipCutscene = document.getElementById('btn-skip-cutscene');
  const endingActions = document.getElementById('ending-actions');
  const btnPlayExtra = document.getElementById('btn-play-extra');
  const MAIN_STORY_LAST_IDX = LEVELS.findIndex(l => l.id === '07-vigils');
  const EXTRA_NOCTURNE_IDX = LEVELS.findIndex(l => l.id === '08-nocturne');

  optSunPace.value = String(opts.dayDuration);
  optBold.checked = opts.boldMotifs;
  optReduced.checked = opts.reducedMotion;
  optDebug.checked = opts.debug;
  debugHud.style.display = opts.debug ? 'block' : 'none';

  const sound = new Soundtrack();
  sound.setVolume('music', level01(saved.music));
  sound.setVolume('effects', level01(saved.effects));
  const renderer = new CathedralRenderer(canvas, LADY_FILES[params.get('lady') || saved.lady] ? '' : params.get('lady') || saved.lady);
  const hud = new Hud({
    onKiln: () => { input.kilnQueued = true; },
    onRetry: () => restartLevel(),
  });

  let levelIndex = 0;
  let state = createSim(LEVELS[0], undefined, opts.dayDuration);
  let replayDriver = null;
  let inAttract = !params.get('level');   // the title screen is up
  let waiting = true;      // the sun stands still until her first step
  let taught = 0;          // seconds walked since then; the lesson stays up a little longer
  let watch = null;        // LightWatch: is home still within reach?
  let result = null;       // how the last walk went, shown while she comes home
  let cutscene = null; // null | { type: 'tale' | 'fail' | 'ending', time: number, broke?: boolean }
  let titleTime = 0;
  let bench = null;                       // set by js/bench: places her and the camera instead of the title
  let fade = 1.0;

  function fireEasterEggJump() {
    if (cutscene) return;
    sound.init();
    if (triggerStatueJump(state)) {
      waiting = false;
      sound.playJump();
      renderer.spawnBurst3D(state.x - 8.0, 0.4, state.y, 7, 24, 1.8);
    }
  }

  secretBrickBtn.addEventListener('click', e => {
    e.stopPropagation();
    fireEasterEggJump();
  });

  const rig = renderer.rig;
  const viewName = document.getElementById('view-name');
  function chooseView(id, quiet, keep = true) {
    const v = rig.setView(id);
    if (v.personal) rig.gaze.yaw = state.moving || !waiting ? state.yaw : (rig.face(state), rig.gaze.yaw);
    document.body.dataset.view = v.id;
    viewName.textContent = v.name;
    document.querySelectorAll('#view-choice input').forEach(r => { r.checked = r.value === v.id; });
    if (v.id !== 'eyes') input.freeMouse();
    if (keep) Progress.set('chosenView', v.id);
    if (!quiet) hud.say(v.id === 'eyes' && !hud.touch ? 'Through her eyes. Click the picture to look with the mouse.' : v.name, 2.4);
  }
  const nextView = () => chooseView(VIEWS[(VIEWS.indexOf(rig.view) + 1) % VIEWS.length].id);
  let outside = FIRST.view;                  // the view to come back to from her eyes
  function toggleEyes() {
    if (rig.view.id === 'eyes') chooseView(outside); else { outside = rig.view.id; chooseView('eyes'); }
  }
  btnCam.addEventListener('click', () => { nextView(); letGo(btnCam); });

  /* Give the keyboard back to the game after a mouse click, but not after a key press */
  function letGo(button) { if (!button.matches(':focus-visible')) button.blur(); }

  /* 'title', 'tale', 'cutscene' or 'play': decides which layer is shown and who gets the keys */
  function setMode(mode) {
    document.body.dataset.mode = mode;
    titleOverlay.classList.toggle('hidden', mode !== 'title');
    titleOverlay.inert = mode !== 'title';
    appEl.inert = mode !== 'play';
    cutsceneUI.classList.toggle('active', mode === 'cutscene');
    cutsceneUI.classList.toggle('ending', Boolean(cutscene) && cutscene.type === 'ending');
    taleUI.classList.toggle('active', mode === 'tale');
    taleUI.inert = mode !== 'tale';
    btnMenu.hidden = mode !== 'play' && mode !== 'title';
    btnSound.hidden = mode !== 'tale' && mode !== 'title';          // during play it is in the menu
    if (mode === 'play' || mode === 'cutscene') { rig.shot = null; renderer.statue.gaze = null; }
    if (mode !== 'play') input.release();
  }

  function loadLevel(idx, tOverride, replayTicks) {
    levelIndex = ((idx % LEVELS.length) + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[levelIndex];
    state = createSim(lvl, tOverride, dayOf(lvl, opts.dayDuration));
    replayDriver = replayTicks ? new ReplayDriver(replayTicks) : null;
    waiting = !replayTicks;
    taught = 0;
    result = null;
    watch = inAttract || replayTicks ? null : new LightWatch(lvl, state.dayDuration);
    renderer.setLevel(lvl);
    rig.face(state);
    hud.name.textContent = lvl.name;

    // Switch celestial sundial arc between Sun and Silver Moon
    const isMoon = Boolean(lvl.moonlit);
    sunArcSvg.classList.toggle('moonlit', isMoon);
    sunGlow.setAttribute('fill', isMoon ? 'url(#moonGlow)' : 'url(#sunGlow)');
    sunTrack.setAttribute('stroke', isMoon ? 'url(#moonArcGrad)' : 'url(#arcGrad)');

    renderLevelList();
  }

  function restartLevel() {
    cutscene = null;
    setMode('play');
    loadLevel(levelIndex);
  }

  /* A hall for scenes: the first hour's red window, or the white light of noon */
  function openHall(kind) {
    const lvl = kind === 'noon' ? INTRO_LEVEL : TALE_HALL;
    if (renderer.level !== lvl) renderer.setLevel(lvl);
    renderer.statue.mode = 'normal';
    state = createSim(lvl, 0.4, opts.dayDuration);
    state.color = 4;
    replayDriver = null; watch = null; result = null; waiting = true;
  }

  let bowed = false;                                 // on the title the Queen curtsies once each time she comes out
  function showTitle() {
    cutscene = null;
    inAttract = true;
    titleTime = 0; bowed = false;
    openHall(TITLE_SCENE.hall);
    renderTitle();
    setMode('title');
  }

  /* The tale. Afterwards the story goes on to wherever it was asked for from. */
  const taleUI = document.getElementById('tale-ui');
  const teller = new TaleTeller({
    calm: () => opts.reducedMotion,
    onPage: page => { openHall(page.hall); freshPage = true; },
    onEnd: () => { const go = cutscene && cutscene.then; cutscene = null; if (go) go(); },
  });
  let freshPage = false;
  function startTale(then) {
    inAttract = false;
    sound.init();
    cutscene = { type: 'tale', time: 0, then };
    setMode('tale');
    teller.start();
  }

  function setCaption(text) {
    if (!text) {
      cutsceneCaption.classList.remove('visible');
    } else {
      cutsceneCaption.textContent = text;
      cutsceneCaption.classList.add('visible');
    }
  }

  // Dramatic 3D Breaking Cutscene when failing a level at sunset or moonset
  function startFailBreakCutscene() {
    cutscene = { type: 'fail', time: 0, broke: false };
    setMode('cutscene');
    endingCredits.classList.remove('visible');
    endingActions.classList.remove('visible');
    btnSkipCutscene.style.display = 'block';
    setCaption(state.level.moonlit ? 'The last moonbeam fades…' : 'The last ray fades…');
    sound.playSunset();
  }

  function finishFailBreakCutscene() {
    setCaption('');
    restartLevel();
  }

  function startEndingCutscene(isExtraBonus = false) {
    inAttract = false;
    replayDriver = null;
    const targetIdx = isExtraBonus ? EXTRA_NOCTURNE_IDX : MAIN_STORY_LAST_IDX;
    loadLevel(targetIdx, isExtraBonus ? 0.45 : 0.28);
    state.inWindow = true;
    state.windowGlow = 1.0;
    state.color = LEVELS[targetIdx].goal.mask;
    cutscene = { type: 'ending', time: 0, isExtraBonus };
    setMode('cutscene');
    btnSkipCutscene.style.display = 'none';
    endingCredits.classList.remove('visible');
    endingActions.classList.remove('visible');
    btnPlayExtra.style.display = isExtraBonus ? 'none' : 'inline-block';
    setCaption(isExtraBonus
      ? 'Even beneath the silver moon, her stained glass shines.'
      : 'Back in the glass, before the sun could set.');
    sound.playWin();
  }

  function enterGame(idx = 0) {
    cutscene = null;
    inAttract = false;
    setMode('play');
    sound.init();
    loadLevel(idx);
    Progress.reached(LEVELS[levelIndex].id);
  }

  const titleHoursEl = document.getElementById('title-hours');
  const btnEnter = document.getElementById('btn-enter');
  const btnSkipIntro = document.getElementById('btn-skip-intro');
  const resumeIndex = () => LEVELS.findIndex(l => l.id === Progress.data.last);
  function renderTitle() {
    const at = resumeIndex();
    btnEnter.textContent = at >= 0 ? `Continue: ${LEVELS[at].name}` : 'Begin';
    btnSkipIntro.textContent = at >= 0 ? 'The tale' : 'Skip the tale';
    titleHoursEl.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hour-chip' + (lvl.extra ? ' extra' : '');
      b.innerHTML = lvl.name + (Progress.done(lvl.id) ? '<span class="tick" role="img" aria-label="finished">✓</span>' : '');
      b.onclick = () => enterGame(idx);
      titleHoursEl.appendChild(b);
    });
  }
  const firstTime = () => resumeIndex() < 0;
  btnEnter.disabled = document.getElementById('btn-skip-intro').disabled = false;
  btnEnter.onclick = () => {
    PhoneLink.ask({ fill: true });                    // Android goes full screen and turns; an iPhone is turned already
     if (firstTime()) startTale(() => enterGame(0)); else enterGame(resumeIndex()); };
  btnSkipIntro.onclick = () => { if (firstTime()) enterGame(0); else startTale(showTitle); };
  document.getElementById('btn-tale').onclick = () => {
    const back = inAttract ? showTitle : (i => () => enterGame(i))(levelIndex);
    closeAllModals();
    startTale(back);
  };
  btnSkipCutscene.onclick = () => { if (cutscene && cutscene.type === 'fail') finishFailBreakCutscene(); };
  document.getElementById('btn-play-again').onclick = () => startTale(() => enterGame(0));
  btnPlayExtra.onclick = () => enterGame(EXTRA_NOCTURNE_IDX);
  document.getElementById('btn-back-title').onclick = showTitle;

  window.addEventListener('keydown', e => {
    if (!cutscene || dialogOpen()) return;
    const go = e.code === 'Space' || e.code === 'Enter', onButton = document.activeElement instanceof HTMLButtonElement;
    if (cutscene.type === 'tale') {
      if (e.code === 'Escape') { e.preventDefault(); teller.onEnd(); }
      else if (e.code === 'ArrowRight' || (go && !onButton)) { e.preventDefault(); teller.turn(1); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); teller.turn(-1); }
    } else if (cutscene.type === 'fail' && (go || e.code === 'Escape')) { e.preventDefault(); finishFailBreakCutscene(); }
  });

  const levelListEl = document.getElementById('level-list');
  function renderLevelList() {
    levelListEl.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement('button');
      btn.className = 'level-item' + (idx === levelIndex && !inAttract ? ' current' : '') + (lvl.extra ? ' extra' : '');
      const best = Progress.best(lvl.id, dayOf(lvl, opts.dayDuration));
      const here = idx === levelIndex && !inAttract;
      if (here) btn.setAttribute('aria-current', 'true');
      btn.type = 'button';
      btn.innerHTML = `<span><strong>${lvl.name}</strong><small>${lvl.desc}</small></span>`
        + `<span class="result">${best === null ? (here ? 'Now' : '') : `<b>✓ Home</b>${best.toFixed(1)} s of light left`}</span>`;
      btn.onclick = () => { closeAllModals(); enterGame(idx); };
      levelListEl.appendChild(btn);
    });
  }

  function runReferenceTests() {
    let passed = 0;
    const lines = TEST_VECTORS.map(([id, x, y, t, expected]) => {
      const lvl = LEVELS.find(l => l.id === id);
      const got = lightAt(lvl, x, y, t);
      const ok = got === expected;
      if (ok) passed++;
      return `<div class="${ok ? 'pass' : 'fail-txt'}">${ok ? 'PASS' : 'FAIL'} ${id} (${x}, ${y}, t=${t}) -> ${got} (expected ${expected})</div>`;
    });
    const sumEl = document.getElementById('test-summary');
    sumEl.textContent = `${passed} of ${TEST_VECTORS.length} light checks passed`;
    sumEl.className = 'test-summary' + (passed === TEST_VECTORS.length ? '' : ' fail');
    document.getElementById('test-list').innerHTML = lines.join('');
  }

  document.getElementById('btn-run-solver').onclick = () => {
    const box = document.getElementById('solver-results');
    box.innerHTML = 'Solving…';
    setTimeout(() => {
      box.innerHTML = '';
      LEVELS.forEach((lvl, idx) => {
        const res = solveLevelBFS(lvl, dayOf(lvl, opts.dayDuration));
        const row = document.createElement('div');
        row.className = 'solver-row';
        row.innerHTML = `<span><strong>${lvl.name}</strong> — <span class="${res.solvable ? 'pass' : 'fail-txt'}">${res.solvable ? res.seconds.toFixed(2) + 's' : 'Unsolvable'}</span> (${res.ticks.length} ticks)</span>`;
        const playBtn = document.createElement('button');
        playBtn.className = 'mini-btn';
        playBtn.textContent = 'Watch';
        playBtn.setAttribute('aria-label', `Watch the walk for ${lvl.name}`);
        playBtn.disabled = !res.solvable;
        playBtn.onclick = () => {
          closeAllModals();
          cutscene = null;
          inAttract = false;
          setMode('play');
          sound.init();
          loadLevel(idx, undefined, res.ticks);
        };
        row.appendChild(playBtn);
        box.appendChild(row);
      });
    }, 30);
  };

  /* Dialogs stack: Settings opened from Pause closes back to Pause. While any is
   * open the sun, and everything else in the simulation, stands still. */
  const dialogs = [...document.querySelectorAll('dialog')];
  const dialogOpen = () => dialogs.some(d => d.open);
  function closeAllModals() { dialogs.reverse().forEach(d => { if (d.open) d.close(); }); dialogs.reverse(); }
  function openModal(id) {
    if (id === 'modal-tests') runReferenceTests();
    if (id === 'modal-levels') renderLevelList();
    input.release();
    const d = document.getElementById(id);
    if (!d.open) d.showModal();
  }
  function openMenu() { if (!btnMenu.hidden && !dialogOpen()) openModal('modal-menu'); }
  function pause() { if (document.body.dataset.mode === 'play') openMenu(); }

  const on = (id, fn) => { document.getElementById(id).onclick = fn; };
  on('btn-menu', openMenu);
  on('btn-levels', () => openModal('modal-levels'));
  on('btn-settings', () => openModal('modal-settings'));
  on('btn-how', () => openModal('modal-how'));
  on('btn-credits', () => openModal('modal-credits'));
  on('btn-software', () => openModal('modal-software'));
  on('btn-tests', () => openModal('modal-tests'));
  on('btn-pause-restart', () => { closeAllModals(); restartLevel(); });
  on('btn-pause-title', () => { closeAllModals(); showTitle(); });

  function toggleMute(val) {
    opts.muted = val;
    sound.setMuted(val);
    btnMute.setAttribute('aria-pressed', String(val));
    document.getElementById('mute-label').textContent = val ? 'Sound is off' : 'Sound is on';
    Progress.set('muted', val);
    if (!val) sound.init();
    showSound();
  }
  btnMute.onclick = () => toggleMute(!opts.muted);

  /* Music from the title on. A browser may hold sound back until the page is touched; then the
   * first touch or key, wherever it lands, lets the music in, and until then the button says so. */
  let heldBack = false;
  function showSound() {
    const label = opts.muted ? 'Sound off' : sound.playing || !sound.ctx ? 'Sound on' : 'Play the music';
    btnSound.setAttribute('aria-pressed', String(!opts.muted && label !== 'Play the music'));
    btnSound.setAttribute('aria-label', label);
    btnSound.classList.toggle('held', label === 'Play the music');
    btnSound.querySelector('span').textContent = label;
  }
  sound.onChange = showSound;
  for (const touch of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(touch, () => {
    const waits = !opts.muted && !sound.playing;
    if (touch === 'pointerdown' || touch === 'keydown') heldBack = waits;
    if (waits) sound.init();
  }, true);
  btnSound.onclick = () => { if (heldBack) heldBack = false; else toggleMute(!opts.muted); };

  const btnFull = document.getElementById('btn-full');
  btnFull.hidden = !document.fullscreenEnabled;
  const showFull = on => { btnFull.firstChild.textContent = on ? 'Leave full screen' : 'Full screen'; };
  function toggleFull() {
    if (btnFull.hidden) return;
    if (PhoneLink.inside) return PhoneLink.ask({ fill: !PhoneLink.full });
    const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    if (done && done.catch) done.catch(() => hud.say('This browser did not allow full screen'));
  }
  btnFull.onclick = toggleFull;
  document.addEventListener('fullscreenchange', () => { if (!PhoneLink.inside) showFull(document.fullscreenElement); });

  // On a phone: held sideways or upright
  const optWay = document.getElementById('opt-way');
  document.getElementById('row-way').hidden = !PhoneLink.inside;
  optWay.onchange = () => PhoneLink.ask({ way: optWay.value });
  PhoneLink.onChange = () => { optWay.value = PhoneLink.way; showFull(PhoneLink.full); };
  PhoneLink.start();

  // The four views, as radio buttons in the menu
  document.getElementById('view-choice').innerHTML = VIEWS.map(v => `<label><input type="radio" name="view" value="${v.id}"><span>${v.name}</span></label>`).join('');
  document.getElementById('view-choice').addEventListener('change', e => chooseView(e.target.value, true));

  document.getElementById('how-rules').innerHTML = [
    [4, 'She is made of coloured glass. Light of her own colour holds her up; any other colour, or shadow, breaks her.'],
    [7, 'White light holds everyone. The white circles under the chandeliers are always safe, and she comes back to the last one.'],
    [3, 'A kiln gives her a new colour. Step up to it and press Space, or tap it.'],
    [5, 'Her place in the narrow window is empty. Its border shows the colour she must be when she gets there.'],
  ].map(([m, t]) => `<li>${swatch(m)}<span>${t}</span></li>`).join('') + `<li class="sun"><i></i><span>The coloured light crosses the floor as the sun moves, a little slower in the harder hours. The day starts with her first step.</span></li><li class="thing"><i></i><span>Tables, chairs and chests stand in her way, never in the way of the light. Walk round them.</span></li>`;
  document.getElementById('how-mixes').innerHTML = [[6, 3, 2], [5, 3, 1], [6, 5, 4]]
    .map(([a, b, c]) => `<li>${swatch(a)} ${COLOUR_NAMES[a]} <i>through</i> ${swatch(b)} ${COLOUR_NAMES[b]} <i>leaves</i> ${swatch(c)} ${COLOUR_NAMES[c]}</li>`).join('');

  const optQuality = document.getElementById('opt-quality'), optLook = document.getElementById('opt-look');
  const optLady = document.getElementById('opt-lady');
  const chooseLady = async id => {
    optLady.disabled = true;
    try { await fetchLady(id); renderer.setLady(id); } catch (e) { console.warn(e); }
    optLady.value = renderer.lady;
    optLady.disabled = false;
  };
  optLady.value = renderer.lady;
  optLady.onchange = async () => { await chooseLady(optLady.value); Progress.set('lady', renderer.lady); };
  if (LADY_FILES[params.get('lady') || saved.lady]) chooseLady(params.get('lady') || saved.lady);
  optQuality.value = opts.quality;
  optQuality.onchange = () => { opts.quality = optQuality.value; Progress.set('quality', opts.quality); resScale = opts.quality === 'low' ? FLOOR_SCALE : 1; syncSize(); };
  optLook.value = String(Math.round(opts.look * 100));
  optLook.oninput = () => { opts.look = Number(optLook.value) / 100; Progress.set('look', opts.look); };
  for (const name of ['music', 'effects']) {
    const el = document.getElementById(`opt-${name}`);
    el.value = String(Math.round(sound.volume[name] * 100));
    el.oninput = () => { sound.setVolume(name, Number(el.value) / 100); Progress.set(name, Number(el.value) / 100); };
    if (name === 'effects') el.onchange = () => sound.playKiln();
  }
  if (opts.muted) toggleMute(true);

  optSunPace.onchange = () => {
    opts.dayDuration = Number(optSunPace.value);
    Progress.set('dayDuration', opts.dayDuration);
    if (cutscene) return;
    if (!inAttract) loadLevel(levelIndex);
  };
  optBold.onchange = () => { opts.boldMotifs = optBold.checked; Progress.set('boldMotifs', opts.boldMotifs); };
  optReduced.onchange = () => { opts.reducedMotion = optReduced.checked; Progress.set('reducedMotion', opts.reducedMotion); };
  optDebug.onchange = () => {
    opts.debug = optDebug.checked;
    debugHud.style.display = opts.debug ? 'block' : 'none';
  };

  document.querySelectorAll('[data-close]').forEach(el => { el.onclick = () => el.closest('dialog').close(); });
  dialogs.forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));   // the backdrop

  // Leaving the tab pauses the walk and the music
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); if (sound.ctx) sound.ctx.suspend().catch(() => {}); }
    else if (sound.ctx && !opts.muted) sound.ctx.resume().catch(() => {});
  });

  const input = new InputController(appEl, canvas, touchBarEl, {
    isPlaying: () => document.body.dataset.mode === 'play' && !dialogOpen(),
    onKey: (code, e) => {
      if (code === 'KeyR') restartLevel();
      else if (code === 'KeyC') nextView();
      else if (code === 'KeyV') toggleEyes();
      else if (code === 'KeyF') toggleFull();
      else if (code === 'KeyM') toggleMute(!opts.muted);
      else if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); pause(); }
      else if (code === 'Space' || code === 'Enter') { hurryHome(); if (code === 'Space' && farFromKiln()) input.kilnQueued = false; }
    },
    isPersonal: () => rig.personal,
    wantsMouse: () => rig.view.id === 'eyes' && document.body.dataset.mode === 'play' && !dialogOpen(),
    onMouseLost: pause,                    // Escape gave the mouse back
    onOrbit: (dx, dy) => {
      if (document.body.dataset.mode !== 'play') return;
      const k = rig.personal ? opts.look : 1;
      rig.drag(dx * k, dy * k);
    },
    onZoom: deltaY => { if (document.body.dataset.mode === 'play') rig.zoom(deltaY); },
    onResetCam: () => rig.home(),
    onStageClick: (ndcX, ndcY) => {
      const hit = renderer.pickStageClick(ndcX, ndcY, state.level);
      if (hit && hit.type === 'brick') fireEasterEggJump();
      if (hit && hit.type === 'kiln') {
        if (farFromKiln()) return null;      // let a thumb landing there still steer
        input.kilnQueued = true;
      }
      return hit;
    },
  });

  /* True, and said aloud, when she asks for a colour out of a kiln's reach */
  function farFromKiln() {
    if (state.won || state.sunsetFailed || state.shatterTime > 0 || replayDriver) return false;
    const { kilns } = state.level;
    if (kilns.some(k => Math.hypot(state.x - k.x, state.y - k.y) <= k.r)) return false;
    hud.say(kilns.length ? 'Walk up to the kiln first' : 'No kiln in this hour: her colour is already right');
    return true;
  }

  /* Skip the rest of the homecoming once it has been seen */
  function hurryHome() { if (state.won && state.winTime > 1.2) state.winTime = Math.max(state.winTime, 3.35); }

  const FLOOR_SCALE = ON_PHONE ? 0.5 : 0.65;          // how far the picture may shrink to keep up
  let resScale = opts.quality === 'low' ? FLOOR_SCALE : ON_PHONE && opts.quality === 'auto' ? 0.8 : 1.0, raiseAfter = 0, patience = 20000, smoothMs = 16.6, lastResizeCheck = 0, trial = null, heldUntil = 0;
  function syncSize() {
    const rect = canvas.getBoundingClientRect();
    // Past 2560 pixels across the extra detail is invisible and only costs frames
    const dpr = Math.min(window.devicePixelRatio || 1, ON_PHONE ? 1.75 : 2, 2560 / Math.max(1, rect.width));
    renderer.resize(
      Math.max(480, Math.round(rect.width * dpr * resScale)),
      Math.max(270, Math.round(rect.height * dpr * resScale))
    );
  }
  // The stage changes shape with the window, the view and the scene
  if (window.ResizeObserver) new ResizeObserver(() => syncSize()).observe(canvas); else window.addEventListener('resize', syncSize);

  // Esc on the title opens the menu too, and M works before the game has the keys
  window.addEventListener('keydown', e => { if (e.code === 'KeyM' && !btnSound.hidden && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) toggleMute(!opts.muted); });
  window.addEventListener('keydown', e => { if (e.code === 'Escape' && !e.defaultPrevented && inAttract && !dialogOpen()) { e.preventDefault(); openMenu(); } });

  const reqLvl = params.get('level');
  const reqT = params.get('t') !== null ? Number(params.get('t')) : undefined;
  renderTitle();
  chooseView(params.get('view') || saved.chosenView || FIRST.view, true, false);
  if (reqLvl) {
    titleOverlay.style.transition = 'none';            // straight to the hour, no title fading out over it
    setMode('play');
    setTimeout(() => { titleOverlay.style.transition = ''; }, 1000);
    loadLevel(Math.max(0, LEVELS.findIndex(l => l.id === reqLvl)), reqT);
  } else {
    showTitle();
  }
  syncSize();

  /* The title card covers the left of a wide screen and the bottom of a tall one: aim past her */
  function frameBesideCard(shot) {
    if (rig.aspect > 1.15) {
      const dx = shot.look[0] - shot.pos[0], dz = shot.look[2] - shot.pos[2], d = Math.hypot(dx, dz), off = (rig.aspect > 1.8 ? -0.35 : -0.30) * Math.min(rig.aspect, 2.1) * 0.62 * d * 0.5;
      for (const at of [shot.look, shot.pos]) { at[0] += -dz / d * off; at[2] += dx / d * off; }
    } else { shot.look[1] -= 0.42; shot.pos[1] -= 0.10; }
  }

  /* Close to her the way home is often out of the picture: hang a small window over it, or at the edge nearest to it */
  const homeAt = new THREE.Vector3();
  function pointHome() {
    const goal = state.level.goal, away = Math.hypot(goal.x - state.x, goal.y - state.y);
    if (inAttract || cutscene || !rig.personal || state.won || state.sunsetFailed || state.shatterTime > 0 || away < 1.5) return hud.markHome(null);
    const cam = renderer.camera, half = Math.tan(cam.fov * Math.PI / 360);
    homeAt.set(goal.x - 8, 0.35, goal.y).applyMatrix4(cam.matrixWorldInverse);
    const ahead = -homeAt.z, x = homeAt.x / (Math.max(ahead, 0.01) * half * cam.aspect), edge = 0.91;
    if (ahead > 0.3 && Math.abs(x) < edge) hud.markHome({ x, y: clamp(homeAt.y / (ahead * half), -0.5, 0.55), side: 0 }, goal.mask);
    else hud.markHome({ x: homeAt.x < 0 ? -edge : edge, y: 0.12, side: homeAt.x < 0 ? -1 : 1 }, goal.mask);
  }
  const buzz = ms => { if (ON_PHONE && !opts.reducedMotion && navigator.vibrate) navigator.vibrate(ms); };

  let lastNow = performance.now();
  let acc = 0, drawn = false;

  function loop(now) {
    const frameMs = now - lastNow;
    lastNow = now;
    const dtSec = Math.min(frameMs / 1000, 0.05);
    if (frameMs < 90) smoothMs = smoothMs * 0.94 + frameMs * 0.06;      // a longer gap is loading, not drawing

    if (opts.quality === 'auto' && now - lastResizeCheck > 900) {
      lastResizeCheck = now;
      // Drop quickly, climb back slowly, and wait longer after each climb that did not hold
      if (smoothMs > 19 && now > heldUntil && (resScale > FLOOR_SCALE || trial)) {
        trial = trial || { scale: resScale, ms: smoothMs };
        const small = resScale <= FLOOR_SCALE || trial.scale - resScale > 0.19;
        if (small && smoothMs > trial.ms * 0.93) {
          // Smaller was not faster: something else sets the pace, a phone saving its battery perhaps. Then stay sharp.
          resScale = trial.scale; trial = null; heldUntil = now + 60000; syncSize();
        } else if (resScale > FLOOR_SCALE) {
          resScale = Math.max(FLOOR_SCALE, resScale - 0.1); raiseAfter = now + patience; patience = Math.min(patience * 2, 240000); syncSize();
        }
      } else if (smoothMs < 17.2) {
        trial = null;
        if (resScale < 1.0 && now > raiseAfter) { resScale = Math.min(1.0, resScale + 0.05); raiseAfter = now + 4000; syncSize(); }
      }
    }

    acc += Math.min(frameMs / 1000, 0.1);
    if (dialogOpen()) acc = 0;
    while (acc >= SIM_DT) {
      if (cutscene) {
        cutscene.time += SIM_DT;
        if (cutscene.type === 'tale') {
          teller.step(SIM_DT);
          if (cutscene) state.walkPhase += SIM_DT * 5.4;
        } else if (cutscene.type === 'fail') {
          const ct = cutscene.time;
          if (ct < 1.05) {
            // Cracks rapidly spread across the crystal statue before shattering
            state.dangerTime = GRACE_TIME * clamp(ct / 0.95, 0, 1);
            if (Math.abs(ct - 0.35) < SIM_DT || Math.abs(ct - 0.72) < SIM_DT) sound.playCrack(false);
          } else if (!cutscene.broke) {
            cutscene.broke = true;
            renderer.statue.launchFailBreak(state);
            renderer.spawnBurst3D(state.x - 8.0, 0.55, state.y, state.color, 52, 2.8);
            sound.playCrack(true);
            setCaption('…and the glass gives way.');
          } else if (ct > 2.6 && ct < 4.1) {
            setCaption(state.level.moonlit
              ? 'A new moon calls the shards back together.'
              : 'A new dawn calls the shards back together.');
          } else if (ct >= 4.2) {
            finishFailBreakCutscene();
          }
        } else if (cutscene.type === 'ending') {
          const ct = cutscene.time;
          state.t = 0.22 + 0.56 * (0.5 - 0.5 * Math.cos(ct * 0.38));
          state.windowGlow = 0.92 + 0.12 * Math.sin(ct * 2.2);
          if (ct > 2.8) {
            setCaption(cutscene.isExtraBonus ? 'A secret moonlit encore complete.' : 'Home before sunset.');
            endingCredits.classList.add('visible');
            endingActions.classList.add('visible');
          }
        }
      } else {
        const liveCmd = input.sample();
        if (liveCmd.camPan !== 0) rig.pan(liveCmd.camPan * SIM_DT * (rig.personal ? opts.look : 1));
        const cmd = replayDriver ? replayDriver.next() : (inAttract ? { vx: 0, vy: 0, useKiln: false } : { ...liveCmd, ...rig.steer(liveCmd.vx, liveCmd.vy) });
        if (Math.hypot(cmd.vx, cmd.vy) > 0.02 || cmd.useKiln) {
          if (waiting) sound.init();
          waiting = false;
        }
        if (!waiting) stepSim(state, cmd);
        if (!waiting && state.moving) taught += SIM_DT;

        if (!inAttract) {
          if (state.justKilned) {
            sound.playKiln();
            renderer.spawnBurst3D(state.x - 8.0, 0.35, state.y, state.color, 28, 1.8);
          }
          if (state.justJumped) {
            sound.playJump();
            renderer.spawnBurst3D(state.x - 8.0, 0.35, state.y, 7, 22, 1.6);
          }
          if (state.justShattered) {
            sound.playCrack(true); buzz(90);
            hud.broke(lightAt(state.level, state.shatterOrigin.x, state.shatterOrigin.y, state.t));
            renderer.spawnBurst3D(state.shatterOrigin.x - 8.0, 0.45, state.shatterOrigin.y, state.color, 36, 2.3);
          }
          if (state.justWon) {
            if (!replayDriver) {
              const share = 1 - state.winStartT, id = state.level.id;
              const rank = Progress.finish(id, share);
              result = { rank, spare: share * state.dayDuration, best: Progress.best(id, state.dayDuration) };
            }
            sound.playWin(); buzz(40);
            renderer.spawnBurst3D(state.winOrigin.x - 8.0, 0.5, state.winOrigin.y, state.color, 46, 2.7);
          }
          if (state.justSunset) {
            startFailBreakCutscene();
          }
          if (state.dangerTime > 0.05 && !state.wasDanger) {
            state.wasDanger = true;
            sound.playCrack(false); buzz(25);
          }
        }

        if (state.won && state.winTime >= WIN_DURATION) {
          if (replayDriver) {
            restartLevel();
          } else if (levelIndex === MAIN_STORY_LAST_IDX) {
            startEndingCutscene(false);
          } else if (LEVELS[levelIndex].extra) {
            startEndingCutscene(true);
          } else {
            enterGame(levelIndex + 1);
          }
        }
      }
      acc -= SIM_DT;
    }

    sound.setLightMask(state.underLight);

    const [sx, sy] = sunArcPoint(state.t);
    sunOrb.setAttribute('cx', sx.toFixed(3)); sunOrb.setAttribute('cy', sy.toFixed(3));
    sunGlow.setAttribute('cx', sx.toFixed(3)); sunGlow.setAttribute('cy', sy.toFixed(3));
    sunArcSvg.classList.toggle('urgent', !cutscene && !state.won && state.t > 0.80);

    fade = cutscene && cutscene.type === 'tale' ? teller.fade
      : (cutscene && cutscene.type === 'fail' && cutscene.time > 3.55)
        ? clamp(1.0 - (cutscene.time - 3.55) / 0.65, 0, 1)
        : (state.won ? clamp(1.0 - (state.winTime - 3.35) / 0.65, 0, 1) : 1.0);

    if (!inAttract && !cutscene) {
      const walking = !waiting && !state.won && !state.sunsetFailed && !dialogOpen();
      if (watch && walking) watch.think(state);
      hud.update({ state, lost: Boolean(watch && watch.lost), waiting, teaching: taught < 2.5, replay: Boolean(replayDriver), result, personal: rig.personal });
    }

    // Scenes place her, the sun and the camera themselves
    if (bench) rig.shot = bench(state, dtSec);
    else if (cutscene && cutscene.type === 'tale') {
      rig.shot = stageScene(TALE[teller.page], teller.progress, state, renderer.statue, rig.aspect, true);
      taleTime.style.transform = `scaleX(${opts.reducedMotion ? 0 : clamp(teller.time / teller.seconds, 0, 1)})`;
    } else if (inAttract) {
      titleTime += dtSec;
      const turn = titleTime % TITLE_TURN.end;
      if (turn < TITLE_TURN.bow) bowed = false;
      else if (!bowed) { bowed = true; if (renderer.statue.curtsy && !opts.reducedMotion) renderer.statue.curtsy(); }
      const k = opts.reducedMotion ? 0.4 : 0.5 - 0.5 * Math.cos(titleTime * 0.085);
      const shot = rig.shot = stageScene(TITLE_SCENE, k, state, renderer.statue, rig.aspect, true, titleStep(titleTime, opts.reducedMotion));
      renderer.statue.gaze = new THREE.Vector3(...shot.pos);
      frameBesideCard(shot);
    }

    renderer.draw(state, opts, now * 0.001, dtSec, fade, cutscene, Boolean(replayDriver));
    pointHome();
    if (!drawn) { drawn = true; document.body.classList.add('ready'); sound.init(); setTimeout(showSound, 500); }

    if (opts.debug) {
      debugHud.textContent =
        `${state.level.id} [3D]  t=${state.t.toFixed(3)} (auto ${state.dayDuration}s)\n` +
        `pos=(${state.x.toFixed(2)}, ${state.y.toFixed(2)})  col=${state.color} light=${state.underLight}\n` +
        `${smoothMs.toFixed(1)} ms (${Math.round(1000 / Math.max(1, smoothMs))} fps)  ${renderer.w}x${renderer.h}`;
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  if (opts.debug || params.has('new-lady')) window.leadlight = { teller, set bench(step) { bench = step; }, get rig() { return rig; }, setMode, startTale, showTitle, chooseView, get state() { return state; }, renderer, opts, loadLevel, sound, get watch() { return watch; }, get waiting() { return waiting; } };

  // play.html?new-lady: a bench for trying a figure from outside the game (js/bench)
  if (params.has('new-lady')) {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'js/bench/bench.css'; document.head.append(css);
    for (const f of ['report.js', 'bench.js']) { const s = document.createElement('script'); s.src = `js/bench/${f}`; s.async = false; document.head.append(s); }
  }
}
