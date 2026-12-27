'use strict';

/* The page around the game on a phone (phone.html).
 *
 * Android can turn the screen itself, once the game is full screen. An iPhone cannot, so
 * while the phone is held upright the game is laid out for the long side and turned by a
 * quarter: tilt the phone to the left and it is the right way up. Settings has "Upright" for
 * anyone who needs the phone to stay as it is. */
(() => {
  const KEY = 'leadlight.phone', frame = document.getElementById('game'), turn = document.getElementById('turn'), edges = document.getElementById('edges');
  let way = 'sideways';
  try { if (localStorage.getItem(KEY) === 'upright') way = 'upright'; } catch { /* not kept, then */ }

  const tell = message => { if (frame.contentWindow) frame.contentWindow.postMessage({ leadlight: message }, '*'); };

  function fit() {
    const w = window.innerWidth, h = window.innerHeight, turned = way === 'sideways' && h > w;
    turn.style.width = `${turned ? h : w}px`;
    turn.style.height = `${turned ? w : h}px`;
    turn.style.transform = turned ? `translateX(${w}px) rotate(90deg)` : 'none';
    const s = getComputedStyle(edges), [top, right, bottom, left] = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft];
    tell({ way, full: Boolean(document.fullscreenElement), edges: turned ? [right, bottom, left, top] : [top, right, bottom, left] });
  }

  async function fill(on) {
    try {
      if (!on) { if (document.fullscreenElement) await document.exitFullscreen(); return; }
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (way === 'sideways') await screen.orientation.lock('landscape');
    } catch { /* an iPhone: the page is turned instead */ }
  }

  window.addEventListener('message', e => {
    if (e.source !== frame.contentWindow || !e.data || !e.data.leadlight) return;
    const said = e.data.leadlight;
    if (said.ready) { frame.classList.add('here'); fit(); }
    if (said.fill !== undefined) fill(Boolean(said.fill));
    if (said.way) {
      way = said.way === 'upright' ? 'upright' : 'sideways';
      try { localStorage.setItem(KEY, way); } catch { /* only for now */ }
      if (way === 'upright') { try { screen.orientation.unlock(); } catch { /* was never locked */ } }
      fit();
    }
  });
  for (const what of ['resize', 'orientationchange']) window.addEventListener(what, fit);
  document.addEventListener('fullscreenchange', fit);
  frame.addEventListener('load', () => { frame.classList.add('here'); frame.contentWindow.focus(); });

  fit();
  frame.src = `play.html${location.search}`;
})();
