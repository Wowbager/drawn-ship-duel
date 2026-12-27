import './style.css';
import ship1 from '../ships/ship1.json' with { type: 'json' };
import ship2 from '../ships/ship2.json' with { type: 'json' };
import ship3 from '../ships/ship3.json' with { type: 'json' };
import { shipStats, type ShipDesign } from '../sim/design.ts';
import { World, type Ship, type Teams } from '../sim/world.ts';
import { Pilot } from '../sim/ai.ts';
import { Input } from './input.ts';
import { Renderer } from './render.ts';
import { blockSvg, shipSvg } from './pen.ts';
import { StarMap, type Fight } from '../campaign/map.ts';
import { FAMILIES } from '../campaign/rules.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const designs = [ship1, ship2, ship3] as ShipDesign[];
/** The ships that can be picked as enemies. A scanned ship is only ever the player's. */
const FOES = designs.length;
// The scanner opens the game with ?ship=<id>.
const scanned = new URLSearchParams(location.search).get('ship');
if (scanned) try {
  const r = await fetch(`/api/ships/${encodeURIComponent(scanned)}`);
  if (r.ok) designs.push(await r.json() as ShipDesign);
} catch { /* no scanner here: play with the three drawn ships */ }
const DT = 1 / 60;

/** The player's ship and the enemy fleet, as positions in `designs`. When watching, the computer flies both sides. */
type Mode = { player: number; foes: number[]; watch: boolean; /** A fight on the star map, which brings its own fleets. */ campaign?: Fight };
let mode: Mode = { player: 0, foes: [1], watch: true };
const teams = (m: Mode): Teams => m.campaign ? [m.campaign.fleet, m.campaign.enemies] : [[designs[m.player]], m.foes.map((i) => designs[i])];
let world = new World(teams(mode), 1);
let pilots: Pilot[] = [];
/** The ship the player flies. When it is lost, the next one in the fleet. */
let mine = 0;
let state: 'map' | 'menu' | 'fight' | 'paused' | 'over' = 'menu';
let sinceEnd = 0, lag = 0, tipUntil = 9;

const view = new Renderer();
const input = new Input($('field'), $('stick'), $('fire'));

const tips: Record<string, [string, string]> = {
  ship1: ['Rockets fly straight, so aim with the whole ship. Bubbles set them off early: strike while the bubble is down.', 'Fast, fragile, six rocket launchers'],
  ship2: ['Your bubble hurts ships and sets rockets off early, but drains your tanks. Corner the raider, then pulse.', 'Slow, tough, four Mk2 pulsars'],
  ship3: ['Charge with the front cannons, then swing side-on: the shotguns fire by themselves. Your shield barely repairs itself, so make it last.', 'Huge, quick, ten shotguns and a shield'],
};
const tipFor = (d: ShipDesign) => tips[d.id] ?? ['Your own ship. Find out what it is good at.', 'Scanned from your drawing'];
/** A fitting enemy fleet for each ship, until the player picks their own. */
const usual = [[0, 1, 0], [1, 0, 0], [3, 2, 0], [0, 1, 0]];
const MOST = 8;
let chosen = designs.length > FOES ? FOES : 0, fleet = [...usual[chosen]], touched = false;

function menu() {
  const total = fleet.reduce((n, x) => n + x, 0);
  designs.forEach((_, i) => {
    $(`pick${i}`).setAttribute('aria-pressed', String(i === chosen));
    if (i >= FOES) return;
    $(`count${i}`).textContent = String(fleet[i]);
    $<HTMLButtonElement>(`less${i}`).disabled = fleet[i] === 0 || total === 1;
    $<HTMLButtonElement>(`more${i}`).disabled = total >= MOST;
  });
}
const go = (watch: boolean) => start({ player: chosen, foes: fleet.flatMap((n, i) => Array<number>(n).fill(i)), watch });

for (const [i, d] of designs.entries()) {
  const s = shipStats(d);
  if (i >= FOES) {
    const extra = $('pick0').cloneNode(true) as HTMLElement;
    extra.id = `pick${i}`;
    extra.querySelector('strong')!.textContent = d.name;
    $('pick0').before(extra);
  }
  const card = $(`pick${i}`);
  card.querySelector('.drawing')!.innerHTML = shipSvg(d);
  card.querySelector('.about')!.textContent = tipFor(d)[1];
  const time = (n: number, exact: number) => (Number.isFinite(n) ? `${n < exact ? n.toFixed(1) : Math.round(n)} s` : 'never');
  const rows: [string, string][] = [
    ['Fires for', s.fireCost ? time(s.fireSeconds, 5) : 'no guns'], ['Refills in', time(s.refillSeconds, 10)],
    ['Armour', `${Math.round(s.armour)}`], ['Top speed', s.topSpeed.toFixed(1)],
    ...(s.shield ? [['Shield', `${Math.round(s.shield)}`] as [string, string]] : []),
  ];
  card.querySelector('dl')!.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  card.addEventListener('click', () => { chosen = i; if (!touched) fleet = [...usual[i]]; menu(); });
  if (i < FOES) for (const [id, by] of [['less', -1], ['more', 1]] as const) $(`${id}${i}`).addEventListener('click', () => { fleet[i] += by; touched = true; menu(); });
}

const starMap = new StarMap(designs.slice(0, FOES), (campaign) => start({ player: 0, foes: [], watch: false, campaign }));
for (const d of designs.slice(FOES)) starMap.keep(d);

function start(m: Mode) {
  mode = m;
  world = new World(teams(m), (Math.random() * 2 ** 31) | 0);
  pilots = world.ships.map((s) => new Pilot(world, s.index));
  view.watching = m.watch;
  view.pilot = mine = 0;
  view.load(world);
  input.clear();
  sinceEnd = lag = 0;
  for (const t of [0, 1]) {
    const side = world.ships.filter((s) => s.team === t);
    $(`name${t}`).textContent = (side.length > 1 ? `${side.length} ships` : side[0].design.name) + (m.watch ? '' : t ? ' (computer)' : side.length > 1 ? ' (yours)' : ' (you)');
    $(`shieldRow${t}`).hidden = $(`shieldTube${t}`).hidden = !side.some((s) => s.stats.shield);
  }
  $('tip').textContent = m.campaign ? m.campaign.star.about : m.watch ? 'Computer against computer' : tipFor(world.ships[0].design)[0];
  (document.activeElement as HTMLElement | null)?.blur();
  tipUntil = 9;
  show('fight');
}

/** The box after a fight on the map: what you learned, and which drawings it wakes. */
function news(f: Fight, won: boolean) {
  const box = $('news'), say = (words: string) => { const p = document.createElement('p'); p.textContent = words; box.append(p); };
  if (!won) return say(`${f.star.name} holds. Try another fleet, or another star.`);
  const r = starMap.win(f.star);
  if (!r.first) return;
  if (r.family) {
    const k = FAMILIES[r.family];
    box.innerHTML = blockSvg(...k.icon);
    say(`You learned ${k.name}: ${k.about}.`);
    say(r.woke.length ? `Now awake: ${r.woke.map((w) => `${w.blocks} ${w.blocks === 1 ? 'block' : 'blocks'} in ${w.name}`).join(', ')}.` : 'None of your drawings use it yet. Time to draw one?');
  }
  if (r.points) say(`${r.points} more fleet points.`);
  if (r.finished) say('That was the last star. The whole map is yours.');
}

function show(next: typeof state) {
  state = next;
  document.body.dataset.state = next;
  $('menu').hidden = next !== 'menu';
  $('map').hidden = next !== 'map';
  if (next === 'map') starMap.draw();
  $('news').replaceChildren();
  const onMap = !!mode.campaign;
  $('dialog').hidden = next !== 'paused' && next !== 'over';
  $('resume').hidden = next !== 'paused';
  if (next === 'paused') $('verdict').textContent = 'Paused';
  if (next === 'over') {
    const w = world.winner;
    $('verdict').textContent = w === null || w < 0 ? 'Everyone is out' : mode.watch ? (w === 0 || mode.foes.length === 1 ? `${teams(mode)[w][0].name} wins` : 'The group wins') : w === 0 ? 'You win' : onMap && world.ships.filter((s) => s.team === 0).length > 1 ? 'Your fleet is destroyed' : 'Your ship is destroyed';
    if (onMap) news(mode.campaign!, w === 0);
  }
  $('home').textContent = onMap ? 'Back to the map' : 'Choose a ship';
  // After a win on the map the way on is the map, not the same fight.
  const on = onMap && next === 'over' && world.winner === 0;
  $('home').classList.toggle('main', on); $('again').classList.toggle('main', !on);
  $('home').style.order = on ? '-1' : '';
  // Focus the box, not a button: someone still holding space to fire must not restart by accident.
  if (next === 'paused' || next === 'over') $('dialog').focus();
  $('swap').hidden = onMap || mode.watch || mode.foes.length > 1 || mode.foes[0] === mode.player;
}

$('begin').addEventListener('click', () => go(false));
$('watch').addEventListener('click', () => go(true));
$('again').addEventListener('click', () => start(mode));
$('swap').addEventListener('click', () => start({ player: mode.foes[0], foes: [mode.player], watch: false }));
$('home').addEventListener('click', () => show(mode.campaign ? 'map' : 'menu'));
$('toMap').addEventListener('click', () => show('map'));
$('toDuel').addEventListener('click', () => show('menu'));
$('resume').addEventListener('click', () => { $('resume').blur(); show('fight'); });
$('pause').addEventListener('click', () => { $('pause').blur(); if (state === 'fight') show('paused'); });
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'fight') show('paused'); else if (state === 'paused') show('fight'); }
  if (e.code === 'KeyR' && (state === 'over' || state === 'paused' || state === 'fight')) start(mode);
});
addEventListener('blur', () => { if (state === 'fight' && !mode.watch) show('paused'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'fight') show('paused'); });

/** One set of bars per side; a group's bars add up all its ships. */
function bars(t: number) {
  const side = world.ships.filter((s) => s.team === t), alive = side.filter((s) => s.alive);
  const total = (get: (s: Ship) => number, of = side) => of.reduce((n, s) => n + get(s), 0);
  const set = (id: string, now: number, full: number) => {
    $(`${id}${t}`).style.scale = `1 ${full ? now / full : 0}`;
    $(`${id}Text${t}`).textContent = `${now > 0 ? Math.max(1, Math.round(now)) : 0}`;
  };
  const energy = total((s) => s.energy, alive), most = total((s) => s.stats.energy);
  set('armour', total((s) => s.armour), total((s) => s.stats.armour));
  set('shield', total((s) => s.shield, alive), total((s) => s.stats.shield));
  set('energy', energy, most);
  $(`note${t}`).textContent = !alive.length ? 'Out' : side.length > 1 ? `${alive.length} of ${side.length} left`
    : energy >= most - 0.5 ? 'Tanks full' : side[0].pause > 0 ? 'Recharge paused' : 'Recharging';
}

function step() {
  if (!mode.watch && !world.ships[mine].alive && world.winner === null) {
    const next = world.ships.find((s) => s.team === 0 && s.alive);
    if (next) {
      view.pilot = mine = next.index;
      $('tip').textContent = `That ship is lost. You now fly ${next.design.name}, under the orange arrow.`;
      tipUntil = world.time + 4;
    }
  }
  world.ships.forEach((s, i) => { s.controls = i === mine && !mode.watch ? input.read() : pilots[i].think(DT); });
  world.step(DT);
  view.collect();
}

function frame(ms: number) {
  const dt = Math.min(0.1, Math.max(0, ms / 1000)); // the first frame can be stamped before the page finished loading
  if (state === 'fight' || state === 'over') {
    for (lag += dt; lag >= DT; lag -= DT) step();
    [0, 1].forEach(bars);
    $('tip').classList.toggle('gone', world.time > tipUntil);
    if (state === 'fight' && world.winner !== null && (sinceEnd += dt) > 1.6) show('over');
  }
  if (state !== 'paused') {
    view.sideInset = innerWidth < 700 ? 44 : 66;
    view.draw(dt);
  }
}

// The bars carry the same symbols as the drawings.
for (const [kind, block] of [['shield', 'energyShield'], ['armour', 'armour'], ['energy', 'tank']] as const)
  for (const e of document.querySelectorAll(`.bar.${kind} .sign`)) { e.setAttribute('role', 'img'); e.innerHTML = blockSvg(block, 2, 2); }

await view.start($('stage'));
view.load(world);
menu();
// Served by the scanner, the game can send you back there for another drawing.
if (location.pathname === '/game') {
  $<HTMLAnchorElement>('drawNew').href = matchMedia('(pointer: coarse)').matches ? '/phone' : '/';
  $('drawNew').hidden = false;
}
// Someone who just scanned a ship wants to fly it.
show(designs.length > FOES ? 'menu' : 'map');
view.app.ticker.stop();
let last = performance.now();
requestAnimationFrame(function loop(now) { frame(now - last); last = now; requestAnimationFrame(loop); });
// For poking at a fight from the browser console.
Object.assign(window, { duel: { get world() { return world; }, get state() { return state; }, start } });
