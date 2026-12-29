/**
 * The first look around a hangar: one thing at a time is lit up and named. A step ends when the player does what it is about, or with Next. The last one ends with the button that leads on.
 * No DOM, so it can be tested. The welcome before it, for a player without ships, is in welcome.ts.
 */
export type TourSeen = { /** Rows of the list were pressed so far. */ picked: number; /** Whether the ship on show is built, can be built now, or neither. Null where nothing is built, as in quick battles. */ build: 'built' | 'can' | 'cannot' | null };
export type TourId = 'list' | 'ship' | 'bars' | 'build' | 'on';
export type TourStep = { id: TourId; text: string; next: string | null };

export class HangarTour {
  private readonly ids: readonly TourId[];
  private at: number;
  private now: TourSeen;
  private readonly picked: number;
  constructor(first: TourSeen, at = 0) { this.now = first; this.picked = first.picked; this.ids = first.build === null ? ['list', 'ship', 'bars', 'on'] : ['list', 'ship', 'bars', 'build', 'on']; this.at = Math.max(0, at); this.skip(); }

  get index() { return this.at; }
  get of() { return this.ids.length; }
  get step(): TourStep | null {
    const id = this.ids[this.at], { build } = this.now;
    switch (id) {
      case undefined: return null;
      case 'list': return { id, text: 'All your ships are in this list. Press one to look at it.', next: 'Next' };
      case 'ship': return { id, text: 'This is the ship you chose. Press it whenever you want to change it.', next: 'Next' };
      case 'bars': return { id, text: 'The bars show what it is good at.', next: 'Next' };
      case 'build': return build === 'can' ? { id, text: 'It is only a plan so far. Press Build to make it fly.', next: null } : { id, text: 'It is only a plan so far. The button says what is missing before you can build it.', next: 'Next' };
      case 'on': return build === null ? { id, text: 'It is ready. Use it in a battle, or draw another one.', next: null } : { id, text: build === 'built' ? 'Your ship is ready. Now pick a fight on the map.' : 'Fights on the map bring what you need.', next: null };
    }
  }
  /** Something changed. True when another step is on, or the words of this one changed. */
  see(s: TourSeen): boolean {
    const was = this.at, before = this.now.build;
    this.now = s;
    // Whoever builds has found the list, the ship and the button.
    if (s.build === 'built' && before !== 'built') this.at = Math.max(this.at, this.ids.indexOf('on'));
    else if (this.ids[this.at] === 'list' && s.picked > this.picked) this.at++;
    this.skip();
    return this.at !== was || before !== s.build;
  }
  next() { this.at++; this.skip(); }
  private skip() { if (this.ids[this.at] === 'build' && this.now.build === 'built') this.at++; }
}
