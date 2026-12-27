import { GlProgram } from 'pixi.js';

const VERSION = '#version 300 es\n';
/** Full precision, because phones would otherwise round places on the battlefield to whole pixels and worse. */
export const program = (name: string, vertex: string, fragment: string) => GlProgram.from({ name, vertex: VERSION + vertex.trim(), fragment: VERSION + fragment.trim(), preferredFragmentPrecision: 'highp', preferredVertexPrecision: 'highp' });
