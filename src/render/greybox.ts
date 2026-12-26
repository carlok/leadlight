import type { Level, Panel } from '../rules/types.ts';
import { HORIZON, ROUNDEL_R, ROUNDEL_Z, STAGE_H, STAGE_W, Y_PER_Y, Y_PER_Z, screenY } from '../rules/world.ts';
import type { FigureArt } from './figure.ts';
import { FlatBatch } from './flat.ts';
import { createProgram } from './gl.ts';
import { LIGHT_GLSL, setLight } from './lightGlsl.ts';
import { PALETTE } from './palette.ts';
import type { Rgb } from './palette.ts';
import type { MaskImage, Renderer, View } from './renderer.ts';

const LEAD: Rgb = [0.02, 0.02, 0.03];

/** Milestone 2: the rules in flat colour, nothing else. */
export function createGreybox(canvas: HTMLCanvasElement, figure: FigureArt): Renderer {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw new Error('This game needs WebGL2.');

  const room = createProgram(gl, `
    out vec2 P;
    void main() {
      vec2 q = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      P = vec2(q.x * .5 + .5, .5 - q.y * .5) * vec2(${STAGE_W.toFixed(2)}, ${STAGE_H.toFixed(2)});
      gl_Position = vec4(q, 0, 1);
    }`, `
    precision highp float;
    precision highp int;
    in vec2 P;
    out vec4 o;
    uniform vec3 uPalette[8];
    uniform bool uMaskOnly;
    ${LIGHT_GLSL}
    void main() {
      vec2 floorP = vec2(P.x, (P.y - ${HORIZON.toFixed(2)}) / ${Y_PER_Y.toFixed(2)});
      if (uMaskOnly) {
        o = vec4(float(floorP.y > 0. ? lightAt(floorP) : 0) / 255.);
        return;
      }
      if (floorP.y > 0.) {
        int m = lightAt(floorP);
        vec2 joint = (.5 - abs(fract(floorP) - .5)) / fwidth(floorP);
        float line = 1. - smoothstep(.5, 1.5, min(joint.x, joint.y));
        o = vec4(m == 0 ? vec3(.085, .09, .12) + line * .035 : uPalette[m] * (1. - line * .12), 1);
      } else {
        int m = glassAt(0, vec2(P.x, (${HORIZON.toFixed(2)} - P.y) / ${Y_PER_Z.toFixed(2)}));
        o = vec4(m > 0 ? uPalette[m] : vec3(.13, .135, .17), 1);
      }
    }`);
  const empty = gl.createVertexArray();
  const batch = new FlatBatch(gl);

  const drawRoom = (level: Level, t: number, maskOnly: boolean): void => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(room);
    gl.bindVertexArray(empty);
    setLight(gl, room, level, t);
    gl.uniform3fv(gl.getUniformLocation(room, 'uPalette'), PALETTE.flat());
    gl.uniform1i(gl.getUniformLocation(room, 'uMaskOnly'), maskOnly ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const onScreen = (p: Panel): [number, number][][] =>
    p.regions.map(r => r.poly.map(([u, z]) => [u, screenY(p.y, z)]));

  const drawFigure = (view: View): void => {
    figure.draw(batch, view);
    batch.flush();
  };

  return {
    resize(w, h, dpr) {
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
    },

    render(view) {
      const { level, state, t } = view;
      drawRoom(level, t, false);

      for (const p of level.panels) {
        if (p.y === 0) for (const pts of onScreen(p)) batch.outline(pts, 0.09, LEAD);
      }
      const { goal } = level;
      const won = state.phase === 'won';
      batch.ellipse(goal.x, screenY(0, ROUNDEL_Z), ROUNDEL_R, ROUNDEL_R * Y_PER_Z, won ? PALETTE[goal.mask] : LEAD);
      batch.ring(goal.x, screenY(0, ROUNDEL_Z), ROUNDEL_R, ROUNDEL_R * Y_PER_Z, 0.05, PALETTE[goal.mask]);
      batch.ring(goal.x, screenY(goal.y), goal.r, goal.r * Y_PER_Y, 0.09, PALETTE[goal.mask]);
      for (const k of level.kilns) {
        batch.ellipse(k.x, screenY(k.y), k.r, k.r * Y_PER_Y, LEAD);
        batch.ellipse(k.x, screenY(k.y), k.r * 0.75, k.r * 0.75 * Y_PER_Y, PALETTE[k.mask]);
      }
      batch.flush();

      // Far to near, with the figure slotted in among the hanging screens.
      let drawn = won;
      for (const p of level.panels.filter(q => q.y > 0).sort((a, b) => a.y - b.y)) {
        if (!drawn && view.y < p.y) {
          drawFigure(view);
          drawn = true;
        }
        const shapes = onScreen(p);
        shapes.forEach((pts, i) => batch.poly(pts, PALETTE[p.regions[i].mask]));
        batch.flush('multiply');
        // A faint film, so the glass shows against dark stone.
        shapes.forEach((pts, i) => batch.poly(pts, PALETTE[p.regions[i].mask], 0.14));
        for (const pts of shapes) batch.outline(pts, 0.07, LEAD);
        for (const pts of shapes) {
          const top = Math.min(...pts.map(q => q[1]));
          for (const [x, y] of pts) if (y === top) batch.line([x, y], [x, 0], 0.025, LEAD);
        }
        batch.flush();
      }
      if (!drawn) drawFigure(view);
    },

    floorMasks(level, t): MaskImage {
      drawRoom(level, t, true);
      const { width, height } = canvas;
      const px = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const masks = new Uint8Array(width * height);
      for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) masks[row * width + col] = px[((height - 1 - row) * width + col) * 4];
      }
      return { width, height, masks };
    },
  };
}
