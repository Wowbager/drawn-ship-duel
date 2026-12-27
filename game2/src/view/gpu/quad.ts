/** What the hand-written shaders of this folder share. */
import { Geometry, Mesh, Shader, type UniformGroup } from 'pixi.js';
import { program } from './program.ts';

/** Turns a corner of a box, from 0 to 1, into a place in the world. `uBox` is left, top, width, height. */
export const BOX_VERTEX = `
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
uniform vec4 uBox;
void main() { vWorld = uBox.xy + aPosition * uBox.zw; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vWorld, 1.0)).xy, 0.0, 1.0); }`;
/** How many circles one shader can draw. */
export const MOST = 48;

/** A mesh that fills one box in the world with a shader. */
export function boxMesh(name: string, fragment: string, resources: Record<string, unknown> & { box: UniformGroup }): Mesh<Geometry, Shader> {
  const geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) });
  return new Mesh({ geometry, shader: new Shader({ glProgram: program(name, BOX_VERTEX, fragment), resources }) });
}
export function dropMesh(m: Mesh<Geometry, Shader>) {
  const { geometry, shader } = m;
  m.destroy(); shader?.destroy(); geometry.destroy(true);
}
/** Puts the box around circles (x, y, r, anything), with some room. */
export function fitBox(box: Float32Array, circles: Float32Array, n: number, room: number) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let i = 0; i < n * 4; i += 4) { const q = circles[i + 2] + room; l = Math.min(l, circles[i] - q); r = Math.max(r, circles[i] + q); t = Math.min(t, circles[i + 1] - q); b = Math.max(b, circles[i + 1] + q); }
  box[0] = l; box[1] = t; box[2] = r - l; box[3] = b - t;
}
