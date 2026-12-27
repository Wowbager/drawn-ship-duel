import './campaign.css';
import { enemyFleet, fleetPoints, isOpen, learned, STARS, type Star } from '../../../core/campaign/rules.ts';
import { FAMILIES, type FamilyId } from '../../../core/ship/parts.ts';
import { frameFor, shipSvg } from '../../../paper/index.ts';
import { add, count, lead, MOST, remove, spent, tidy, whyNot, type Fleet } from '../../fleet.ts';
import { hangar, type Pick } from '../../hangar.ts';
import { topBar } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { counter, dialog, h, plural } from '../../ui.ts';
import { familyIcon, starFight } from './fight.ts';
import { starMap } from './map.ts';
import { nextStar, sleeping, starsWon, wakes } from './progress.ts';

export const create: ScreenOf<'campaign'> = (app) => {
  const { store } = app;
  let ships: Pick[] = [], won: string[] = [], fleet: Fleet = [], picked: Star = STARS[0];
  const progress = h('span', { class: 'soft' }), mapBox = h('div'), about = h('section', { class: 'card about', 'aria-live': 'polite' }), symbols = h('ul', { class: 'symbols' });
  const book = h('div', { class: 'book' }), going = h('ol', { class: 'going', 'aria-label': 'Your fleet, in order' }), points = h('b'), meter = h('i'), note = h('span', { role: 'status' });
  const fight = h('button', { type: 'button', class: 'button main', onclick: () => go() });

  const most = () => fleetPoints(won);
  const byKey = (key: string) => ships.find((s) => s.key === key)!;
  const change = (f: Fleet) => { fleet = f; store.remember('campaign.fleet', fleet); drawCounts(); drawBar(); };

  function read() {
    won = store.won(); ships = hangar(store);
    fleet = tidy(fleet, ships, most(), MOST);
    // Never start with nothing: the first ship that can go.
    if (!fleet.length) fleet = tidy(['raider'], ships, most());
  }
  function drawMap() {
    progress.textContent = `${starsWon(won)} of ${plural(STARS.length, 'star')} won`;
    mapBox.replaceChildren(starMap(won, picked, (s) => { picked = s; store.remember('campaign.star', s.id); drawMap(); drawAbout(); drawBar(); mapBox.querySelector<HTMLElement>(`[data-star=${s.id}]`)?.focus({ preventScroll: true }); }));
  }
  function drawAbout() {
    const s = picked, foes = enemyFleet(s), kinds = [...new Set(foes.map((f) => f.design))], frame = frameFor(kinds), done = won.includes(s.id);
    const prize = [];
    if (done) prize.push(h('p', null, 'You have won this star. Fight here again whenever you like.'));
    else {
      if (s.teaches) {
        const f = s.teaches, wake = ships.map((x) => ({ name: x.design.name, n: wakes(x.design, f) })).filter((w) => w.n);
        prize.push(h('div', { class: 'learn' }, h('span', { html: familyIcon(f) }), h('p', null, `Win to learn ${FAMILIES[f].name}: ${FAMILIES[f].about}.${wake.length ? ` Wakes ${wake.slice(0, 2).map((w) => `${plural(w.n, 'block')} in ${w.name}`).join(', ')}.` : ''}`)));
      }
      prize.push(h('p', null, s.points ? `Also adds ${s.points} fleet points.` : 'The last star. Win it to finish the map.'));
    }
    // Stars with two ways in are balanced for fleets that took both.
    const other = isOpen(s, won) && !won.includes(s.id) ? STARS.find((o) => s.after.includes(o.id) && !won.includes(o.id)) : undefined;
    const hint = other ? [h('p', null, `It is much easier once you have won ${other.name} too.`)] : [];
    about.replaceChildren(h('h2', null, s.name), h('p', { class: 'faction' }, s.faction), h('p', null, s.about), ...hint,
      h('div', { class: 'foes' }, kinds.map((d) => { const mine = foes.filter((f) => f.design === d); return h('figure', { class: mine[0].metal }, h('div', { html: shipSvg(d, { frame }) }), h('figcaption', null, `${mine.length} × ${d.name}`)); })), ...prize);
  }
  function drawSymbols() {
    const known = learned(won);
    symbols.replaceChildren(...(Object.keys(FAMILIES) as FamilyId[]).map((f) => h('li', { class: known.has(f) ? 'known' : '' }, h('span', { html: familyIcon(f) }), h('b', null, FAMILIES[f].name), h('small', null, known.has(f) ? 'Learned' : `At ${STARS.find((s) => s.teaches === f)!.name}`))));
  }

  let cards: { ship: Pick; count: ReturnType<typeof counter>; el: HTMLElement; why: HTMLElement }[] = [];
  function drawBook() {
    const frame = frameFor(ships.map((s) => s.design));
    cards = ships.map((s) => {
      const zz = sleeping(s.design, won), names = zz.needs.map((f) => FAMILIES[f].name), why = h('p', { class: 'why' });
      const tally = counter({ name: s.design.name, change: (by) => change(by > 0 ? add(fleet, ships, s.key, most()) : remove(fleet, s.key)) });
      const el = h('article', { class: 'card ship' },
        h('div', { class: 'drawing', html: shipSvg(s.design, { frame, faint: (b) => zz.blocks.has(b) }) }),
        h('div', { class: 'words' }, h('h3', null, s.design.name), h('p', { class: 'soft' }, `${s.role} · ${plural(s.cost, 'point')}`),
          s.grounded ? h('p', { class: 'grounded' }, s.grounded, ' ', h('a', { href: `#/edit/${encodeURIComponent(s.key)}` }, 'Fix it'))
            : zz.blocks.size ? h('p', { class: 'asleep' }, `${zz.blocks.size} of ${plural(s.design.blocks.length, 'block')} asleep until you learn ${names.join(' and ')}.${zz.armed ? '' : ' No working weapon yet.'}`)
              : h('p', null, 'Every block works.'),
          h('div', { class: 'take' }, tally.el, why)));
      return { ship: s, count: tally, el, why };
    });
    book.replaceChildren(...cards.map((c) => c.el));
    drawCounts();
  }
  function drawCounts() {
    for (const c of cards) {
      const n = count(fleet, c.ship.key), no = whyNot(fleet, ships, c.ship.key, most());
      c.count.set(n, !no);
      c.count.el.hidden = !!c.ship.grounded;
      c.el.classList.toggle('chosen', n > 0);
      c.why.textContent = c.ship.grounded ? '' : no ?? '';
    }
  }
  function drawBar() {
    const used = spent(fleet, ships), first = fleet.length ? byKey(fleet[0]) : null, open = isOpen(picked, won), frame = frameFor(fleet.map((k) => byKey(k).design));
    points.textContent = `${used} of ${most()} fleet points`;
    meter.style.scale = `${used / most()} 1`;
    going.replaceChildren(...fleet.map((k, i) => {
      const s = byKey(k), b = h('button', { type: 'button', 'aria-pressed': i === 0, title: i ? 'Fly this one' : 'You fly this one', 'aria-label': i ? `Fly ${s.design.name}` : `You fly ${s.design.name}`, html: shipSvg(s.design, { frame }), onclick: () => { change(lead(fleet, i)); going.querySelector('button')?.focus(); } });
      return h('li', null, b);
    }));
    note.textContent = !open ? `${picked.name} is locked. Win ${picked.after.map((id) => STARS.find((s) => s.id === id)!.name).join(' or ')} first.`
      : !first ? 'Add a ship to your fleet.'
        : fleet.length === 1 ? `You fly ${first.design.name}.` : `You start in ${first.design.name}. If it is lost, you take over the next. Tap a ship to start in it.`;
    fight.disabled = !open || !fleet.length;
    fight.textContent = `Fight at ${picked.name}`;
  }
  function draw() { read(); drawMap(); drawAbout(); drawSymbols(); drawBook(); drawBar(); }

  function go() {
    if (fight.disabled) return;
    app.go({ screen: 'battle', battle: starFight(app, picked, fleet.map(byKey), ships) });
  }
  async function startOver() {
    const yes = await dialog({ title: 'Start the campaign over?', body: h('p', null, 'You lose your stars, fleet points and learned symbols. Your ships stay.'), choices: [{ value: 'yes', label: 'Start over', look: 'danger' }, { value: 'no', label: 'Keep my progress', look: 'main' }] });
    if (yes !== 'yes') return;
    store.setWon([]);
    picked = nextStar([]);
    scrollTo({ top: 0 });
    draw();
  }

  won = store.won();
  fleet = store.recall<Fleet>('campaign.fleet') ?? [];
  // After a win the remembered star is done, so look at the next one.
  const last = STARS.find((s) => s.id === store.recall<string>('campaign.star'));
  picked = last && isOpen(last, won) && !won.includes(last.id) ? last : nextStar(won);
  draw();
  const stop = store.onChange(() => { if (JSON.stringify(store.won()) !== JSON.stringify(won) || hangar(store).some((s, i) => s.design !== ships[i]?.design)) draw(); });

  return {
    title: 'Campaign', leave: stop,
    el: h('main', null, h('div', { class: 'sheet' },
      topBar('Star map', progress),
      h('div', { class: 'space' }, mapBox, about),
      h('h2', null, 'Your fleet'),
      h('p', null, 'Choose who goes. You can take the same ship more than once.'),
      book,
      h('h2', null, 'Your symbols'),
      h('p', null, 'Reactors, tanks, armour, engines, rockets and cannons work from the start. Other blocks are asleep, just dead weight, until you win the star that teaches them.'),
      symbols,
      h('p', { class: 'over' }, h('button', { type: 'button', class: 'button quiet', onclick: () => void startOver() }, 'Start the campaign over')),
      h('div', { class: 'bar' }, h('div', { class: 'purse' }, points, h('span', { class: 'meter', 'aria-hidden': true }, meter)), going, h('p', null, note), fight))),
  };
};
