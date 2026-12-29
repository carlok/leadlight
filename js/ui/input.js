'use strict';

/* =========================================================================
 * 7. INPUT CONTROLLER (WALK + LOOK + KILN + EASTER EGG)
 *
 * cb.isPlaying() says whether keys and touches belong to the game. While a menu
 * or the title is up they are left to the page, so menus work from the keyboard.
 * ========================================================================= */
const STEERING = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

class InputController {
  constructor(appEl, canvasEl, touchBarEl, cb) {
    this.keys = new Set();
    this.kilnQueued = false;
    this.tabbed = false;           // the focus was moved with Tab, and she has not walked since
    this.stickPointerId = null;
    this.stickOrigin = { x: 0, y: 0 };
    this.stickVec = { x: 0, y: 0 };

    // Mouse camera orbit state
    this.draggingCam = false;
    this.dragMoved = 0;
    this.lastMouse = { x: 0, y: 0 };
    this.locked = false;           // the mouse is held by the game and turns her head
    this.letting = false;
    this.lookPointerId = null;
    this.lookAt = { x: 0, y: 0 };

    this.appEl = appEl;
    this.stickVisual = document.getElementById('stick-visual');
    this.stickKnob = document.getElementById('stick-knob');
    this.cb = cb;

    window.addEventListener('keydown', e => {
      if (e.defaultPrevented || !this.cb.isPlaying() || e.metaKey || e.ctrlKey || e.altKey) return;
      // Space is a button's own only when Tab led there. A closed menu also leaves the focus on its
      // button, and that must not take the kiln's key: walking or Space gives the keyboard back to her.
      if (e.code === 'Tab') this.tabbed = true;
      if (STEERING.has(e.code)) this.tabbed = false;
      if (document.activeElement instanceof HTMLButtonElement && (e.code === 'Space' || STEERING.has(e.code))) {
        if (this.tabbed) return;
        document.activeElement.blur();
      }
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.kilnQueued = true;
      if (!e.repeat) this.cb.onKey(e.code, e);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('pointerdown', () => { this.tabbed = false; }, true);
    // A key released in another window never reports back
    window.addEventListener('blur', () => this.release());

    // Mouse camera orbit (mousedown, mousemove, mouseup) + click-to-kiln / brick
    canvasEl.addEventListener('mousedown', e => {
      if (this.locked) { this.kilnQueued = true; return; }
      this.draggingCam = true;
      this.dragMoved = 0;
      this.lastMouse = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mousemove', e => {
      if (this.locked) return void this.cb.onOrbit(e.movementX * 0.6, e.movementY * 0.6);
      if (!this.draggingCam) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.dragMoved += Math.hypot(dx, dy);
      this.cb.onOrbit(dx, dy);
    });

    window.addEventListener('mouseup', e => {
      if (!this.draggingCam) return;
      this.draggingCam = false;
      if (this.dragMoved < 6) {
        // In her eyes a click takes hold of the mouse, so that moving it turns her head
        if (!this.pick(e, canvasEl) && this.cb.wantsMouse()) this.holdMouse(canvasEl);
      }
    });
    document.addEventListener('pointerlockchange', () => {
      const had = this.locked;
      this.locked = document.pointerLockElement === canvasEl;
      this.draggingCam = false;
      if (had && !this.locked && !this.letting) this.cb.onMouseLost();
      this.letting = false;
    });

    canvasEl.addEventListener('wheel', e => {
      e.preventDefault();
      this.cb.onZoom(e.deltaY);
    }, { passive: false });

    canvasEl.addEventListener('dblclick', () => this.cb.onResetCam());

    // Touch: a stick appears wherever the thumb lands, on the picture or below it
    appEl.addEventListener('pointerdown', e => {
      const below = touchBarEl.contains(e.target);
      if (e.pointerType !== 'touch' && !below) return;
      if (!this.cb.isPlaying() || e.target.closest('button')) return;
      if (e.target === canvasEl && this.pick(e, canvasEl)) return;
      // Her own views need a second thumb: the picture (or its right half) turns the head
      const box = canvasEl.getBoundingClientRect(), upright = touchBarEl.offsetHeight > 0;
      if (!below && this.cb.isPersonal() && (upright || e.clientX > box.left + box.width * 0.45)) {
        if (this.lookPointerId === null) { this.lookPointerId = e.pointerId; this.lookAt = { x: e.clientX, y: e.clientY }; }
        return;
      }
      if (this.stickPointerId === null) this.beginStick(e);
    });

    window.addEventListener('pointermove', e => {
      if (e.pointerId === this.stickPointerId) this.moveStick(e);
      if (e.pointerId === this.lookPointerId) {
        this.cb.onOrbit((e.clientX - this.lookAt.x) * 1.4, (e.clientY - this.lookAt.y) * 1.4);
        this.lookAt = { x: e.clientX, y: e.clientY };
      }
    });

    const endPointer = e => {
      if (e.pointerId === this.stickPointerId) {
        this.dropStick();
      }
      if (e.pointerId === this.lookPointerId) this.lookPointerId = null;
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
  }

  /* A click or tap on something in the picture; true if it hit anything */
  pick(e, canvasEl) {
    const rect = canvasEl.getBoundingClientRect();
    const hit = this.cb.onStageClick(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    return Boolean(hit);
  }

  release() {
    this.keys.clear();
    this.kilnQueued = false;
    this.draggingCam = false;
    this.lookPointerId = null;
    this.dropStick();
    this.freeMouse();
  }

  holdMouse(el) {
    try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* dragging still works */ }
  }
  freeMouse() { if (this.locked) { this.letting = true; document.exitPointerLock(); } }

  dropStick() {
    this.stickPointerId = null;
    this.stickVec = { x: 0, y: 0 };
    this.stickVisual.style.display = 'none';
  }

  beginStick(e) {
    this.stickPointerId = e.pointerId;
    try { this.appEl.setPointerCapture(e.pointerId); } catch { /* finger already lifted */ }
    this.stickOrigin = { x: e.clientX, y: e.clientY };
    this.stickVec = { x: 0, y: 0 };
    this.stickVisual.style.display = 'block';
    this.stickVisual.style.left = `${e.clientX}px`;
    this.stickVisual.style.top = `${e.clientY}px`;
    this.stickKnob.style.transform = 'translate(-50%, -50%)';
  }

  moveStick(e) {
    const maxR = 44;
    let dx = e.clientX - this.stickOrigin.x, dy = e.clientY - this.stickOrigin.y;
    const len = Math.hypot(dx, dy);
    if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
    this.stickVec = { x: dx / maxR, y: dy / maxR };
    this.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  sample() {
    let vx = 0, vy = 0;
    // From behind her or in her eyes the side arrows turn, as in any walking game
    const turns = this.cb.isPersonal(), left = this.keys.has('ArrowLeft'), right = this.keys.has('ArrowRight');
    if (this.keys.has('KeyA') || (left && !turns)) vx -= 1;
    if (this.keys.has('KeyD') || (right && !turns)) vx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) vy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) vy += 1;
    if (!vx && !vy && this.stickPointerId !== null) { vx = this.stickVec.x; vy = this.stickVec.y; }

    const useKiln = this.kilnQueued;
    this.kilnQueued = false;
    let camPan = 0;
    if (this.keys.has('KeyQ') || (left && turns)) camPan -= 1;
    if (this.keys.has('KeyE') || (right && turns)) camPan += 1;
    return { vx, vy, useKiln, camPan };
  }
}
