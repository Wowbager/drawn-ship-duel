/**
 * One picture per ship, worked out on the graphics card: plates, light and soot on them, holes with the pen drawing underneath, the launch,
 * and the energy shield around it all. Places are in paper squares.
 */
import { Shader, UniformGroup, type BufferImageSource, type TextureSource } from 'pixi.js';
import { rgb, SIDES } from '../palette.ts';
import type { TeamId } from '../../core/battle/types.ts';
import { program } from '../gpu/program.ts';
import { REACH } from './drawing.ts';

/** Lights that can fall on one ship at the same time. */
export const LIGHTS = 14;
export const SHIELD_HITS = 4;

const VERTEX = `
in vec2 aPosition;
out vec2 vPaper;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main() { vPaper = aPosition; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`;
const FRAGMENT = `
in vec2 vPaper;
out vec4 result;
uniform sampler2D uHull; uniform sampler2D uDrawing; uniform sampler2D uDamage;
uniform vec4 uColor;
uniform vec2 uCorner; uniform vec2 uHullSpan; uniform vec2 uDrawingSpan; uniform vec2 uDamageSpan;
uniform vec4 uLight[${LIGHTS}]; uniform vec4 uLightColour[${LIGHTS}]; uniform int uLights;
uniform vec4 uShieldHit[${SHIELD_HITS}]; uniform vec3 uShieldColour; uniform float uShield;
uniform vec3 uInk; uniform float uLaunch; uniform float uEmber; uniform float uDead;
float fall(float t) { return t >= 1.0 ? 0.0 : t < 0.15 ? mix(1.0, 0.85, t / 0.15) : t < 0.4 ? mix(0.85, 0.28, (t - 0.15) / 0.25) : mix(0.28, 0.0, (t - 0.4) / 0.6); }
float random(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 at = vPaper - uCorner;
  vec4 plate = texture(uHull, at / uHullSpan);
  vec4 pen = texture(uDrawing, at / uDrawingSpan);
  float depth = (pen.a - 0.5) * ${(2 * REACH).toFixed(1)};
  float cover = plate.a;
  vec3 col = plate.rgb;

  if (cover > 0.0) {
    vec3 worn = texture(uDamage, at / uDamageSpan).rgb;
    // Acid eats pits, soot darkens.
    float pit = worn.b * (0.55 + 0.45 * random(floor(vPaper * 5.0)));
    col = mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.72, 0.78, 0.42) * 0.75, pit * 0.85);
    col *= 1.0 - 0.72 * worn.g;
    // Through a hole one sees the drawing the ship was made from.
    float hole = smoothstep(0.47, 0.52, worn.r) * step(0.12, depth);
    if (worn.r > 0.3) {
      vec3 under = vec3(0.045, 0.085, 0.13) + pen.b * vec3(0.05, 0.075, 0.1) + pen.r * vec3(0.6, 0.74, 0.86);
      under *= mix(0.35, 1.0, smoothstep(0.5, 0.62, worn.r));
      float rim = smoothstep(0.38, 0.47, worn.r) * (1.0 - hole);
      col = mix(col, col * 0.35 + vec3(1.0, 0.48, 0.16) * (0.08 + 0.55 * uEmber), rim);
      col = mix(col, under * cover, hole);
    }
    vec3 light = vec3(0.0);
    for (int i = 0; i < ${LIGHTS}; i++) {
      if (i >= uLights) break;
      light += uLightColour[i].rgb * uLight[i].w * fall(distance(vPaper, uLight[i].xy) / uLight[i].z);
    }
    // Many hits together never get brighter than one strong one.
    float strongest = max(light.r, max(light.g, light.b));
    col += col * light * 2.0 / (1.0 + 0.45 * max(0.0, strongest - 0.6));
    col *= mix(vec3(1.0), vec3(0.42, 0.38, 0.36), uDead);
  }

  if (uLaunch < 1.0) {
    // At the start the ship is still its drawing. Plates close over it from the nose to the back, a row at a time.
    float line = uLaunch * (uHullSpan.y + 3.0) - 1.5 - 1.6 * random(vec2(floor(vPaper.x / 1.5), 3.0));
    float open = step(line, at.y), inside = smoothstep(-0.05, 0.05, depth);
    vec3 paper = mix(vec3(0.93, 0.92, 0.87), vec3(0.66, 0.78, 0.88), pen.g * 0.6);
    paper = mix(paper, uInk, pen.r * 0.92) * 0.86;
    col = mix(col, paper * inside, open); cover = mix(cover, inside, open);
    col += vec3(1.0, 0.8, 0.55) * exp(-pow((at.y - line) / 0.22, 2.0)) * inside * 0.9 * step(0.001, uLaunch);
  }
  result = vec4(col, cover) * uColor;

  if (uShield > 0.0) {
    // It hugs the hull: a clear skin just outside it that fades outwards, and a little light on the plates.
    float outside = -depth, skin = outside > 0.0 ? max(0.85 * exp(-pow((outside - 0.75) / 0.3, 2.0)), 0.42 * exp(-outside / 1.0)) * smoothstep(2.9, 1.8, outside) : 0.3 * exp(-depth / 0.7) + 0.035;
    float hit = 0.0;
    for (int i = 0; i < ${SHIELD_HITS}; i++) hit += uShieldHit[i].z * fall(distance(vPaper, uShieldHit[i].xy) / 6.0);
    result.rgb += mix(uShieldColour, vec3(1.0), min(0.5, hit * 0.4)) * skin * uShield * (1.0 + 2.2 * min(1.0, hit)) * uColor.a;
  }
}`;

export type ShipUniforms = { uLight: Float32Array; uLightColour: Float32Array; uLights: number; uShieldHit: Float32Array; uShield: number; uLaunch: number; uEmber: number; uDead: number };

export function shipShader(team: TeamId, corner: [number, number], hull: TextureSource, hullSpan: [number, number], drawing: BufferImageSource, drawingSpan: [number, number], damage: BufferImageSource, damageSpan: [number, number]) {
  const vec2 = (v: number[]) => ({ value: new Float32Array(v), type: 'vec2<f32>' as const }), number = (value: number) => ({ value, type: 'f32' as const }), ink = parseInt(SIDES[team].ink.slice(1), 16);
  const group = new UniformGroup({
    uCorner: vec2(corner), uHullSpan: vec2(hullSpan), uDrawingSpan: vec2(drawingSpan), uDamageSpan: vec2(damageSpan),
    uLight: { value: new Float32Array(LIGHTS * 4), type: 'vec4<f32>', size: LIGHTS }, uLightColour: { value: new Float32Array(LIGHTS * 4), type: 'vec4<f32>', size: LIGHTS }, uLights: { value: 0, type: 'i32' },
    uShieldHit: { value: new Float32Array(SHIELD_HITS * 4), type: 'vec4<f32>', size: SHIELD_HITS }, uShieldColour: { value: new Float32Array(rgb(SIDES[team].shield)), type: 'vec3<f32>' }, uShield: number(0),
    uInk: { value: new Float32Array(rgb(ink)), type: 'vec3<f32>' }, uLaunch: number(1), uEmber: number(0), uDead: number(0),
  });
  const shader = new Shader({
    glProgram: program('ship', VERTEX, FRAGMENT),
    resources: { ship: group, uHull: hull, uHullSampler: hull.style, uDrawing: drawing, uDrawingSampler: drawing.style, uDamage: damage, uDamageSampler: damage.style },
  });
  return { shader, group, uniforms: group.uniforms as unknown as ShipUniforms };
}
