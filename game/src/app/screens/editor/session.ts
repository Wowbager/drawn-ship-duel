/** One visit to the editor: the ship as it is now, what is chosen, and every step back. No DOM, so all of it can be tested. */
import { cleanName, DesignError, parseDesign, sameDrawing, type Block, type ShipDesign } from '../../../core/ship/design.ts';
import type { Result } from './blocks.ts';
import { findFold, type Fold, type Spot } from './mirror.ts';
import type { HullResult } from './outline.ts';

export type Picked = { block: number } | { spot: Spot } | null;
export type Tool = 'blocks' | 'outline';
type Step = { design: ShipDesign; picked: Picked };

export class Session {
  /** As it was when the editor was opened, to show what changed. */
  readonly start: ShipDesign;
  picked: Picked = null;
  tool: Tool = 'blocks';
  /** The middle line, or null when both sides change by themselves. */
  fold: Fold = null;
  /** What a refused drag would have done, to show it in red. */
  ghosts: Block[] = [];
  private past: Step[] = [];
  private now: Step;
  private future: Step[] = [];
  /** Shown while something is being dragged, not yet part of the ship. */
  private trial: Step | null = null;
  private readonly saved: (d: ShipDesign) => void;
  private readonly changed: () => void;

  /** `save` is called after every finished change, `changed` whenever the picture is out of date. */
  constructor(design: ShipDesign, save: (d: ShipDesign) => void, changed: () => void) { this.start = design; this.now = { design, picked: null }; this.saved = save; this.changed = changed; }

  get design(): ShipDesign { return (this.trial ?? this.now).design; }
  /** Without a drag that is still going on. */
  get settled(): ShipDesign { return this.now.design; }
  get dragging() { return this.trial !== null; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get block(): number | null { return this.picked && 'block' in this.picked && this.picked.block < this.design.blocks.length ? this.picked.block : null; }
  get spot(): Spot | null { return this.picked && 'spot' in this.picked && this.design.hull[this.picked.spot.outline]?.[this.picked.spot.point] ? this.picked.spot : null; }

  pick(p: Picked) { this.cancel(); this.picked = p; this.now = { ...this.now, picked: p }; this.changed(); }
  setTool(t: Tool) { this.cancel(); this.tool = t; this.pick(null); }
  setMirror(on: boolean) { this.cancel(); this.fold = on ? findFold(this.design) : null; this.changed(); }

  /** Makes a change. Returns why not, when it isn't possible; nothing has happened then. */
  apply(r: Result | HullResult): string | null {
    if ('why' in r) return r.why;
    this.cancel();
    return this.commit({ design: r.design, picked: pickedBy(r) });
  }
  /** Shows a drag. A refused one leaves the last possible state on show, with ghosts where it can't go. */
  preview(r: Result | HullResult) {
    if ('why' in r) this.ghosts = ('wanted' in r && r.wanted) || [];
    else { this.ghosts = []; this.trial = { design: r.design, picked: pickedBy(r) }; this.picked = this.trial.picked; }
    this.changed();
  }
  /** The drag ends: what was on show stays. */
  drop(): string | null {
    const t = this.trial;
    this.trial = null; this.ghosts = [];
    const why = t ? this.commit(t) : null;
    this.changed();
    return why;
  }
  cancel() { if (this.trial || this.ghosts.length) { this.trial = null; this.ghosts = []; this.picked = this.now.picked; this.changed(); } }

  undo() { this.cancel(); const s = this.past.pop(); if (s) { this.future.push(this.now); this.jump(s); } }
  redo() { this.cancel(); const s = this.future.pop(); if (s) { this.past.push(this.now); this.jump(s); } }
  /** Replaces the whole ship, for example by the original. Can be undone like anything else. */
  replace(d: ShipDesign): string | null { this.cancel(); return this.commit({ design: d, picked: null }); }
  rename(name: string) { this.cancel(); return this.commit({ design: { ...this.now.design, name: cleanName(name) }, picked: this.picked }); }

  private commit(s: Step): string | null {
    const old = this.now.design;
    this.picked = s.picked;
    if (sameDrawing(s.design, old) && s.design.name === old.name) { this.now = { ...this.now, picked: s.picked }; this.changed(); return null; }
    // The same check that guards saved ships and links, so that what is on screen can always be saved.
    try { parseDesign(s.design); } catch (e) { this.picked = this.now.picked; this.changed(); return e instanceof DesignError ? e.message : 'That is not possible.'; }
    this.past.push(this.now); this.future = []; this.now = s;
    this.saved(s.design); this.changed();
    return null;
  }
  /** What was chosen then is chosen again, with the tool that shows it: keys must never change something unseen. */
  private jump(s: Step) { this.now = s; this.picked = s.picked; if (s.picked) this.tool = 'block' in s.picked ? 'blocks' : 'outline'; this.saved(s.design); this.changed(); }
}
const pickedBy = (r: Exclude<Result | HullResult, { why: string }>): Picked => (r.at === null ? null : typeof r.at === 'number' ? { block: r.at } : { spot: r.at });
