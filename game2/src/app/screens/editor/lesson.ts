/**
 * The first visit to the shipyard: a few short steps beside the ship. The lesson only watches: a step is done once the player has done it,
 * in whatever way, and whoever is faster skips ahead. No DOM, so it can be tested.
 */
export type Seen = { /** What is chosen on the ship. */ picked: 'part' | 'empty' | null; /** Fields without a part. */ empty: number; /** Built exactly as it is now. */ ready: boolean; /** It can be built and paid for as it is. */ can: boolean };
export type StepId = 'part' | 'field' | 'put' | 'look' | 'build';
export type Step = { id: StepId; text: string; /** Nothing to do but read, so it has a button. */ next?: string };

export class YardLesson {
  private at = 0;
  private now: Seen;
  /** Nothing to fill means nothing to learn about filling. */
  readonly steps: readonly StepId[];
  /** `builds`: this ship has to be built, as in the campaign. */
  constructor(first: Seen, builds = true) { this.now = first; this.steps = [...(first.empty ? ['part', 'field', 'put', 'look'] as const : ['part', 'look'] as const), ...(builds ? ['build'] as const : [])]; }

  get index() { return this.at; }
  get done() { return this.at >= this.steps.length; }
  get step(): Step | null {
    const id = this.steps[this.at];
    switch (id) {
      case undefined: return null;
      case 'part': return { id, text: 'This is your ship. Every coloured field is a part. Press one to see what it does.' };
      case 'field': return { id, text: 'The dashed fields are empty, so there is room for more. Press one.' };
      case 'put': return this.now.picked === 'empty' ? { id, text: 'Now choose a part for it from the list. The first one is a good start.' } : { id, text: 'Press an empty field again, then choose a part for it from the list.' };
      case 'look': return { id, text: this.steps.includes('put') ? 'That is all it takes. Both sides change together, and Undo takes anything back.' : 'The list shows what else could stand there. Try anything you like, Undo takes it back.', next: 'Next' };
      case 'build': return this.now.can ? { id, text: 'When you like it, press Build. Taking a ship apart later returns everything it cost.' } : { id, text: 'The button for building says what is still missing. Fights on the map bring materials.', next: 'Done' };
    }
  }
  /** Something changed. True when another step is on. */
  see(s: Seen): boolean {
    const was = this.at, filled = s.empty < this.now.empty, before = this.now.picked;
    this.now = s;
    // Whoever builds has understood.
    if (s.ready && this.steps.includes('build')) { this.at = this.steps.length; return this.at !== was; }
    const id = this.steps[this.at];
    if (filled && (id === 'part' || id === 'field' || id === 'put')) this.at = this.steps.indexOf('look');
    else if (id === 'part' && s.picked) this.at += s.picked === 'empty' && this.steps[1] === 'field' ? 2 : 1;
    else if (id === 'field' && s.picked === 'empty') this.at++;
    return this.at !== was || (id === 'put' && before !== s.picked);
  }
  next() { if (this.step?.next) this.at++; }
}
