import { STAGE_H, STAGE_W } from '../rules/world.ts';
import { createProgram } from './gl.ts';
import type { Rgb } from './palette.ts';

type Pt = readonly [number, number];

/** Collects flat-coloured shapes in stage units and draws them in one call. */
export class FlatBatch {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private data: number[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, `
      layout(location=0) in vec2 pos;
      layout(location=1) in vec4 colour;
      out vec4 v;
      void main() {
        v = colour;
        gl_Position = vec4(pos.x / ${STAGE_W.toFixed(2)} * 2. - 1., 1. - pos.y / ${STAGE_H.toFixed(2)} * 2., 0, 1);
      }`, `
      precision highp float;
      in vec4 v;
      out vec4 o;
      void main() { o = vec4(v.rgb * v.a, v.a); }`);
    this.vao = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
  }

  poly(pts: readonly Pt[], [r, g, b]: Rgb, a = 1): void {
    for (let i = 2; i < pts.length; i++) {
      for (const [x, y] of [pts[0], pts[i - 1], pts[i]]) this.data.push(x, y, r, g, b, a);
    }
  }

  line([ax, ay]: Pt, [bx, by]: Pt, width: number, colour: Rgb, a = 1): void {
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const dx = (bx - ax) / len * width / 2, dy = (by - ay) / len * width / 2;
    // Overshoot by half a width so joints close.
    this.poly([
      [ax - dx - dy, ay - dy + dx], [bx + dx - dy, by + dy + dx],
      [bx + dx + dy, by + dy - dx], [ax - dx + dy, ay - dy - dx],
    ], colour, a);
  }

  outline(pts: readonly Pt[], width: number, colour: Rgb, a = 1): void {
    pts.forEach((p, i) => this.line(p, pts[(i + 1) % pts.length], width, colour, a));
  }

  ellipse(x: number, y: number, rx: number, ry: number, colour: Rgb, a = 1): void {
    this.poly(circle(x, y, rx, ry), colour, a);
  }

  ring(x: number, y: number, rx: number, ry: number, width: number, colour: Rgb, a = 1): void {
    this.outline(circle(x, y, rx, ry), width, colour, a);
  }

  /** 'multiply' darkens what is behind, like a sheet of glass. */
  flush(mode: 'over' | 'multiply' = 'over'): void {
    if (!this.data.length) return;
    const { gl } = this;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.data), gl.STREAM_DRAW);
    gl.enable(gl.BLEND);
    if (mode === 'multiply') gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, this.data.length / 6);
    gl.disable(gl.BLEND);
    this.data = [];
  }
}

const circle = (x: number, y: number, rx: number, ry: number): Pt[] =>
  Array.from({ length: 40 }, (_, i) => {
    const a = i / 40 * Math.PI * 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });
