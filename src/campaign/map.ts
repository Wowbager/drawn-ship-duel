import { shipStats, type ShipDesign } from '../sim/design.ts';
import { blockSvg, frameFor, shipSvg } from '../game/pen.ts';
import { asKnown, cost, enemyFleet, FAMILIES, familyOf, fleetPoints, isOpen, learned, STARS, wakes, type FamilyId, type Star, type StarId } from './rules.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** As many ships as one side can have in a fight. */
const MOST = 8;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const text = (tag: string, words: string, cls = '') => { const e = document.createElement(tag); e.textContent = words; if (cls) e.className = cls; return e; };

// Progress and scanned ships stay in this browser. Without storage the campaign still works, until the page closes.
const KEYS = { won: 'campaign.won', book: 'campaign.sketchbook' };
const load = (key: string): unknown[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window or full */ } };
/** A stored ship is only used if the game can still read it. */
const usable = (d: unknown): d is ShipDesign => {
  try { const s = shipStats(d as ShipDesign); return typeof (d as ShipDesign).name === 'string' && Number.isFinite(s.mass) && Number.isFinite(s.armour) && s.radius > 0; } catch { return false; }
};
const sameDrawing = (a: ShipDesign, b: ShipDesign) => JSON.stringify([a.hull, a.blocks]) === JSON.stringify([b.hull, b.blocks]);

export type Fight = { star: Star; fleet: ShipDesign[]; enemies: ShipDesign[] };
export type Outcome = { family?: FamilyId; points: number; woke: { name: string; blocks: number }[]; first: boolean; finished: boolean };

export class StarMap {
  private won: StarId[];
  private scanned: ShipDesign[];
  private drawn: ShipDesign[];
  private picked: Star;
  /** How many of each drawing to bring, in the order of `book`. */
  private counts: number[] = [];
  private onFight: (f: Fight) => void;

  constructor(drawn: ShipDesign[], onFight: (f: Fight) => void) {
    this.drawn = drawn; this.onFight = onFight;
    this.won = load(KEYS.won).filter((id): id is StarId => STARS.some((s) => s.id === id));
    this.scanned = load(KEYS.book).filter(usable);
    this.picked = this.next();
    this.counts = this.book.map((_, i) => Number(i === this.scanned.length));
    $('mapFight').addEventListener('click', () => this.go());
    // Starting over takes two clicks, and keeps the sketchbook.
    const reset = $('mapReset');
    reset.addEventListener('click', () => {
      if (reset.dataset.sure === undefined) { reset.dataset.sure = ''; reset.textContent = 'Really forget all symbols?'; return; }
      this.won = []; save(KEYS.won, this.won);
      this.counts = this.book.map((_, i) => Number(i === this.scanned.length));
      this.picked = this.next(); this.draw();
    });
    reset.addEventListener('blur', () => this.calmReset());
  }

  /** Scanned ships first: they are the player's own. */
  private get book() { return [...this.scanned, ...this.drawn]; }
  private next() { return STARS.find((s) => isOpen(s, this.won) && !this.won.includes(s.id)) ?? STARS[STARS.length - 1]; }
  private calmReset() { delete $('mapReset').dataset.sure; $('mapReset').textContent = 'Start over'; }

  /** Puts a ship from the scanner in the sketchbook. */
  keep(d: ShipDesign) {
    if (!usable(d) || this.scanned.some((s) => sameDrawing(s, d))) return;
    this.scanned.unshift(d); this.counts.unshift(0);
    save(KEYS.book, this.scanned);
  }

  private spent() { return this.book.reduce((n, d, i) => n + cost(d) * this.counts[i], 0); }

  private go() {
    const known = learned(this.won), fleet = this.book.flatMap((d, i) => Array<ShipDesign>(this.counts[i]).fill(asKnown(d, known)));
    if (fleet.length && this.spent() <= fleetPoints(this.won) && isOpen(this.picked, this.won)) this.onFight({ star: this.picked, fleet, enemies: enemyFleet(this.picked) });
  }

  /** Call when a star is won. Says what is new. */
  win(star: Star): Outcome {
    const first = !this.won.includes(star.id);
    const woke = first && star.teaches ? this.book.map((d) => ({ name: d.name, blocks: wakes(d, star.teaches!) })).filter((w) => w.blocks) : [];
    if (first) { this.won.push(star.id); save(KEYS.won, this.won); this.picked = this.next(); }
    return { first, woke, points: first ? star.points : 0, family: first ? star.teaches : undefined, finished: first && this.won.includes(STARS[STARS.length - 1].id) };
  }

  draw() {
    this.calmReset();
    this.drawStars(); this.drawStar(); this.drawSymbols(); this.drawBook(); this.drawFleet();
  }

  private drawStars() {
    const at = (id: StarId) => STARS.find((s) => s.id === id)!;
    const lines = STARS.flatMap((s) => s.after.map((id) => {
      const a = at(id), bend = (a.y + s.y) / 2 + (s.y > a.y ? 7 : -7), done = this.won.includes(id);
      return `<path class="${done ? 'done' : ''}" d="M${a.x} ${a.y}Q${(a.x + s.x) / 2} ${bend} ${s.x} ${s.y}"/>`;
    }));
    const map = $('stars');
    map.innerHTML = `<svg class="ways" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>`;
    STARS.forEach((s, k) => {
      const won = this.won.includes(s.id), open = isOpen(s, this.won), b = document.createElement('button');
      b.className = `star ${won ? 'won' : open ? 'open' : 'shut'}`;
      b.id = `star-${s.id}`;
      b.style.left = `${s.x}%`; b.style.top = `${s.y}%`;
      b.setAttribute('aria-pressed', String(s === this.picked));
      // A five-pointed star in one pen stroke, each a bit different.
      const tip = (i: number) => { const t = (i * 4 * Math.PI) / 5 - Math.PI / 2 + Math.sin(k * 5 + i) * 0.07, r = 42 + Math.cos(k * 3 + i * 2) * 4; return `${(50 + Math.cos(t) * r).toFixed(1)} ${(52 + Math.sin(t) * r).toFixed(1)}`; };
      b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M${[0, 1, 2, 3, 4, 0].map(tip).join('L')}"/></svg>`;
      b.append(text('span', s.name), text('small', won ? 'Won' : open ? 'Open' : 'Locked'));
      b.addEventListener('click', () => { this.picked = s; this.draw(); $(`star-${s.id}`).focus({ preventScroll: true }); });
      map.append(b);
    });
  }

  private drawStar() {
    const s = this.picked, foes = enemyFleet(s), kinds = [...new Set(foes)], frame = frameFor(kinds);
    $('starName').textContent = s.name;
    $('starFaction').textContent = s.faction;
    $('starAbout').textContent = s.about;
    $('starFoes').replaceChildren(...kinds.map((d) => {
      const f = document.createElement('figure'), n = foes.filter((x) => x === d).length;
      f.style.color = `#${d.ink!.toString(16).padStart(6, '0')}`;
      f.innerHTML = shipSvg(d, frame);
      const c = document.createElement('figcaption');
      c.append(text('b', `${n} × ${d.name}`), text('span', d.role));
      f.append(c);
      return f;
    }));
    const prize = $('starPrize');
    if (this.won.includes(s.id)) { prize.replaceChildren(text('p', 'You have won this star. Fight here again whenever you like.')); return; }
    prize.replaceChildren();
    if (s.teaches) {
      const f = FAMILIES[s.teaches], row = document.createElement('p'), wake = this.book.map((d) => ({ d, n: wakes(d, s.teaches!) })).filter((w) => w.n);
      row.className = 'learn';
      row.innerHTML = blockSvg(...f.icon);
      row.append(text('span', `Win to learn ${f.name}: ${f.about}.${wake.length ? ` Wakes ${wake.slice(0, 3).map((w) => `${plural(w.n, 'block')} in ${w.d.name}`).join(', ')}.` : ''}`));
      prize.append(row);
    }
    prize.append(text('p', s.points ? `Also adds ${s.points} fleet points.` : 'The last star. Win it to finish the map.'));
  }

  private drawSymbols() {
    const known = learned(this.won);
    $('symbols').replaceChildren(...(Object.keys(FAMILIES) as FamilyId[]).map((id) => {
      const li = document.createElement('li'), f = FAMILIES[id], where = STARS.find((s) => s.teaches === id)!;
      li.className = known.has(id) ? 'known' : '';
      li.innerHTML = blockSvg(...f.icon);
      li.append(text('b', f.name), text('span', known.has(id) ? 'Learned' : `At ${where.name}`));
      return li;
    }));
  }

  private drawBook() {
    const known = learned(this.won), book = this.book, frame = frameFor(book), most = fleetPoints(this.won), spent = this.spent(), ships = this.counts.reduce((n, x) => n + x, 0);
    $('book').replaceChildren(...book.map((d, i) => {
      const now = asKnown(d, known), asleep = now.blocks.filter((b) => b.asleep), missing = [...new Set(asleep.map((b) => FAMILIES[familyOf(b)!].name))];
      const s = shipStats(now), armed = s.rockets.length + s.guns.length + s.pulsars.length > 0;
      const card = document.createElement('article');
      card.className = this.counts[i] ? 'going' : '';
      card.innerHTML = shipSvg(now, frame);
      const words = document.createElement('div');
      words.append(text('h3', d.name), text('p', plural(cost(d), 'point')));
      words.append(text('p', !asleep.length ? 'Every block works.' : `${asleep.length} of ${plural(d.blocks.length, 'block')} asleep. Needs ${missing.join(' and ')}.${armed ? '' : ' No working weapon yet.'}`, asleep.length ? 'asleep' : 'awake'));
      const pick = document.createElement('div');
      pick.className = 'count';
      const button = (id: string, sign: string, label: string, by: number, off: boolean) => {
        const b = text('button', sign, 'plain') as HTMLButtonElement;
        b.id = `${id}${i}`; b.disabled = off; b.setAttribute('aria-label', label);
        b.addEventListener('click', () => { this.counts[i] += by; this.drawBook(); this.drawFleet(); const again = $<HTMLButtonElement>(`${id}${i}`); (again.disabled ? $(`${id === 'fewer' ? 'extra' : 'fewer'}${i}`) : again).focus(); });
        return b;
      };
      pick.append(button('fewer', '−', `One fewer ${d.name}`, -1, !this.counts[i]), text('output', String(this.counts[i])), button('extra', '+', `One more ${d.name}`, 1, spent + cost(d) > most || ships >= MOST));
      if (i < this.scanned.length) {
        const out = text('button', 'Tear out', 'quiet');
        out.setAttribute('aria-label', `Tear ${d.name} out of the sketchbook`);
        out.addEventListener('click', () => {
          if (out.dataset.sure === undefined) { out.dataset.sure = ''; out.textContent = 'Really?'; return; }
          this.scanned.splice(i, 1); this.counts.splice(i, 1); save(KEYS.book, this.scanned); this.draw();
        });
        pick.append(out);
      }
      words.append(pick);
      card.append(words);
      return card;
    }));
  }

  private drawFleet() {
    const most = fleetPoints(this.won), spent = this.spent(), first = this.book[this.counts.findIndex((n) => n > 0)], ships = this.counts.reduce((n, x) => n + x, 0), open = isOpen(this.picked, this.won);
    $('fleetPoints').textContent = `${spent} of ${most} fleet points`;
    $('fleetNote').textContent = !open ? `${this.picked.name} is locked. Win ${this.picked.after.map((id) => STARS.find((s) => s.id === id)!.name).join(' or ')} first.`
      : !ships ? 'Add a ship from your sketchbook.'
      : ships === 1 ? `You fly ${first.name}.` : `You start in ${first.name}. The computer flies the other ${ships === 2 ? 'one' : ships - 1}, and you take over the next if yours is lost.`;
    const b = $<HTMLButtonElement>('mapFight');
    b.disabled = !open || !ships || spent > most;
    b.textContent = `Fight at ${this.picked.name}`;
  }
}
