/**
 * Draws any number of glows, streaks and lines in one go. Each piece can cover what is behind it or add its light to it, in any order,
 * because the colours are multiplied beforehand: a piece with no cover only adds.
 */
import { Buffer, BufferUsage, Geometry, Mesh, Shader } from 'pixi.js';
import type { Atlas, Region } from './atlas.ts';
import { program } from './program.ts';

const VERTEX = `
in vec2 aPosition; in vec2 aUV; in vec4 aColor;
out vec2 vUV; out vec4 vColor;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main() { vUV = aUV; vColor = aColor; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`;
const FRAGMENT = `
in vec2 vUV; in vec4 vColor;
uniform sampler2D uAtlas;
out vec4 result;
void main() { result = texture(uAtlas, vUV) * vColor; }`;

/** Numbers per corner: place, place in the atlas, colour. */
const STRIDE = 5;
/** Points of a line as x, y, x, y. */
export type Path = ArrayLike<number>;

export class Painter {
  readonly mesh: Mesh<Geometry, Shader>;
  /** World size of one screen pixel. Lines never get thinner than that, or they would flicker. */
  pixel = 0.05;
  private room = 512;
  private count = 0;
  private place = new Float32Array(this.room * 4 * STRIDE);
  private paint = new Uint32Array(this.place.buffer);
  private corners: Buffer; private order: Buffer;
  private geometry: Geometry;

  constructor(atlas: Atlas) {
    this.corners = new Buffer({ data: this.place, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.order = new Buffer({ data: this.quads(), usage: BufferUsage.INDEX | BufferUsage.COPY_DST });
    const stride = STRIDE * 4, buffer = this.corners;
    this.geometry = new Geometry({
      attributes: { aPosition: { buffer, format: 'float32x2', stride, offset: 0 }, aUV: { buffer, format: 'float32x2', stride, offset: 8 }, aColor: { buffer, format: 'unorm8x4', stride, offset: 16 } },
      indexBuffer: this.order,
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: new Shader({ glProgram: program('painter', VERTEX, FRAGMENT), resources: { uAtlas: atlas.texture.source, uAtlasSampler: atlas.texture.source.style } }) });
    this.mesh.visible = false;
  }
  private quads() {
    const q = new Uint32Array(this.room * 6);
    for (let i = 0, k = 0, v = 0; i < this.room; i++, v += 4) { q[k++] = v; q[k++] = v + 1; q[k++] = v + 2; q[k++] = v; q[k++] = v + 2; q[k++] = v + 3; }
    return q;
  }
  private next() {
    if (this.count === this.room) {
      this.room *= 2;
      const old = this.place;
      this.place = new Float32Array(this.room * 4 * STRIDE); this.place.set(old); this.paint = new Uint32Array(this.place.buffer);
      this.corners.data = this.place; this.order.data = this.quads();
    }
    return this.count++ * 4 * STRIDE;
  }
  private corner(i: number, x: number, y: number, u: number, v: number, colour: number) {
    const p = this.place;
    p[i] = x; p[i + 1] = y; p[i + 2] = u; p[i + 3] = v; this.paint[i + 4] = colour;
  }

  get size() { return this.count; }
  begin() { this.count = 0; }
  /** Sends what was drawn since `begin` to the graphics card. */
  end() {
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    this.geometry.indexCount = this.count * 6;
    this.corners.update(this.count * 4 * STRIDE * 4);
  }

  /** A picture `w` by `h` turned by `angle` (0 is as in the atlas, clockwise), with the point `ax`, `ay` of it at x, y. */
  picture(r: Region, x: number, y: number, w: number, h: number, angle: number, colour: number, ax = 0.5, ay = 0.5) {
    const i = this.next(), c = Math.cos(angle), s = Math.sin(angle), l = -ax * w, t = -ay * h, R = l + w, b = t + h;
    this.corner(i, x + l * c - t * s, y + l * s + t * c, r[0], r[1], colour);
    this.corner(i + STRIDE, x + R * c - t * s, y + R * s + t * c, r[2], r[1], colour);
    this.corner(i + STRIDE * 2, x + R * c - b * s, y + R * s + b * c, r[2], r[3], colour);
    this.corner(i + STRIDE * 3, x + l * c - b * s, y + l * s + b * c, r[0], r[3], colour);
  }
  /** A round picture of radius `r`. */
  spot(region: Region, x: number, y: number, r: number, colour: number) {
    const i = this.next();
    this.corner(i, x - r, y - r, region[0], region[1], colour);
    this.corner(i + STRIDE, x + r, y - r, region[2], region[1], colour);
    this.corner(i + STRIDE * 2, x + r, y + r, region[2], region[3], colour);
    this.corner(i + STRIDE * 3, x - r, y + r, region[0], region[3], colour);
  }
  /** A straight line, with `width` counting both sides. */
  line(region: Region, x0: number, y0: number, x1: number, y1: number, width: number, colour: number) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.max(width, this.pixel * 1.4) / 2 / (Math.hypot(dx, dy) || 1), nx = -dy * l, ny = dx * l, i = this.next(), u = (region[0] + region[2]) / 2;
    this.corner(i, x0 + nx, y0 + ny, u, region[1], colour); this.corner(i + STRIDE, x1 + nx, y1 + ny, u, region[1], colour);
    this.corner(i + STRIDE * 2, x1 - nx, y1 - ny, u, region[3], colour); this.corner(i + STRIDE * 3, x0 - nx, y0 - ny, u, region[3], colour);
  }
  /** A bent line without gaps at its corners. Width and colour can change along the way; `t` runs from 0 to 1. */
  path(region: Region, p: Path, width: number | ((t: number) => number), colour: number | ((t: number) => number)) {
    const n = p.length / 2, u = (region[0] + region[2]) / 2;
    if (n < 2) return;
    let ax = 0, ay = 0, bx = 0, by = 0, paint = 0;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1) * 2, b = Math.min(n - 1, k + 1) * 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], t = k / (n - 1);
      const l = Math.max(typeof width === 'number' ? width : width(t), this.pixel * 1.4) / 2 / (Math.hypot(dx, dy) || 1), nx = -dy * l, ny = dx * l, x = p[k * 2], y = p[k * 2 + 1], c = typeof colour === 'number' ? colour : colour(t);
      if (k) {
        const i = this.next();
        this.corner(i, ax, ay, u, region[1], paint); this.corner(i + STRIDE, x + nx, y + ny, u, region[1], c);
        this.corner(i + STRIDE * 2, x - nx, y - ny, u, region[3], c); this.corner(i + STRIDE * 3, bx, by, u, region[3], paint);
      }
      ax = x + nx; ay = y + ny; bx = x - nx; by = y - ny; paint = c;
    }
  }
  /** Like `path`, for the first `n` points, with a width and a colour for each of them. */
  ribbon(region: Region, p: Path, n: number, width: ArrayLike<number>, colour: ArrayLike<number>) {
    const u = (region[0] + region[2]) / 2, v0 = region[1], v1 = region[3], least = this.pixel * 1.4;
    let ax = 0, ay = 0, bx = 0, by = 0, paint = 0;
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1) * 2, b = Math.min(n - 1, k + 1) * 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], l = Math.max(width[k], least) / 2 / (Math.sqrt(dx * dx + dy * dy) || 1), nx = -dy * l, ny = dx * l, x = p[k * 2], y = p[k * 2 + 1], c = colour[k];
      if (k) {
        const i = this.next();
        this.corner(i, ax, ay, u, v0, paint); this.corner(i + STRIDE, x + nx, y + ny, u, v0, c);
        this.corner(i + STRIDE * 2, x - nx, y - ny, u, v1, c); this.corner(i + STRIDE * 3, bx, by, u, v1, paint);
      }
      ax = x + nx; ay = y + ny; bx = x - nx; by = y - ny; paint = c;
    }
  }
  destroy() {
    this.mesh.shader?.destroy();
    this.mesh.destroy();
    this.geometry.destroy(true);
  }
}

const pack = (c: number, a: number, cover: number) => {
  const k = Math.min(1, Math.max(0, a));
  return (((c >> 16) * k) | (((c >> 8) & 255) * k << 8) | ((c & 255) * k << 16) | (Math.round(255 * k * cover) << 24)) >>> 0;
};
/** A colour that adds its light to what is behind it. */
export const light = (c: number, a: number) => pack(c, a, 0);
/** A colour that covers what is behind it. */
export const solid = (c: number, a: number) => pack(c, a, 1);
