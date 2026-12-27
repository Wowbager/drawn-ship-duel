import './style.css';
import { cellsOf, hasBarrel, SHAPES, shipStats, type Block, type BlockType, type ShipDesign } from '../sim/design.ts';
import { penStrokes, shipSvg } from '../game/pen.ts';
import { Camera } from './camera.ts';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;

type Box = { x: number; y: number; w: number; h: number };
type Found = Box & { type: BlockType | null; mark?: 1 | 2; notch?: -1 | 0 | 1; blocked?: boolean; sure: number; other?: BlockType | null; guesses?: BlockType[]; fixed?: boolean };
type Scan = { id: string; columns: number; rows: number; sureLimit: number; version: string; small: boolean; blocks: Found[]; unread: Box[]; blurry: Box[] };

const NAMES: Record<BlockType, string> = {
  reactor: 'Reactor', tank: 'Tank', armour: 'Armour', armouredTank: 'Armoured tank', energyShield: 'Energy shield',
  speedEngine: 'Speed engine', turnEngine: 'Turning engine', titanEngine: 'Titan engine', reactiveArmour: 'Reactive armour',
  shieldGenerator: 'Shield generator', antimatter: 'Antimatter reactor', reloader: 'Reloader', amplifier: 'More damage', rangeExtender: 'Range extender',
  missiles: 'Guided volley (↑)', missile: 'Guided rocket (↑)', rocket: 'Rocket (↑ or M)', acid: 'Acid rocket (S)',
  pulse: 'Pulse cannon (C)', neutron: 'Neutron cannon (C)', shotgun: 'Shotgun (C)',
  laser: 'Laser cannon (L)', beam: 'Laser beam (L)', lightning: 'Lightning (L)',
  pulsar: 'Pulsar (S)', plasmaWeb: 'Plasma web (S)',
};
const TYPES = Object.keys(NAMES) as BlockType[];
/** The computer's page takes pictures from the clipboard and from files instead of a camera. */
const phone = location.pathname === '/phone';
const session = new URLSearchParams(location.search).get('s');

let scan: Scan | null = null, picked: Found | null = null, finding = false;
let taking: 'ship' | 'closeup' = 'ship';
const camera = new Camera($('video'), (text, good) => { $('hint').textContent = text; $('hint').classList.toggle('good', good); });

function show(id: 'desk' | 'camera' | 'busy' | 'check' | 'ready') {
  for (const s of document.querySelectorAll<HTMLElement>('.screen')) s.hidden = s.id !== id;
  if (id !== 'camera') camera.stop();
}

function fail(text: string) { $('error').querySelector('span')!.textContent = text; $('error').hidden = false; }
$('error').querySelector('button')!.addEventListener('click', () => { $('error').hidden = true; });

async function api<T>(path: string, body?: FormData | object): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, body instanceof FormData ? { method: 'POST', body } : body ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {});
  } catch { throw new Error('No connection to the computer. Is the scanner still running, and are you on the same Wi-Fi?'); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Something went wrong on the computer. Please try again.');
  return data as T;
}

// Taking the photo

async function openCamera(what: typeof taking) {
  taking = what;
  $('error').hidden = true;
  if (!phone) { show('desk'); if (what === 'closeup') $('deskPick').click(); return; }
  show('camera');
  $('cancel').hidden = what === 'ship';
  const live = await camera.start(what === 'closeup');
  $('camera').classList.toggle('still', !live);
  $('noVideo').hidden = live;
  $('pickText').textContent = live ? 'Choose photo' : what === 'closeup' ? 'Take close-up' : 'Take photo';
  $('noVideo').querySelector('h1')!.textContent = what === 'closeup' ? 'Take a close-up' : 'Scan a ship';
  // Without a live preview, the phone's own camera app takes the picture.
  if (live) $('pick').removeAttribute('capture'); else $('pick').setAttribute('capture', 'environment');
}

/** Phones take huge photos. The scanner needs about 2400 pixels, and a smaller file arrives sooner. */
async function shrink(file: Blob): Promise<Blob> {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2400 / Math.max(img.width, img.height));
    if (k === 1 && file.size < 4e6 && file.type === 'image/jpeg') return file;
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d')!;
    // Drawing apps often copy with a see-through background, which a JPEG would turn black.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b ?? file), 'image/jpeg', 0.92));
  } catch { return file; }
}

async function send(photo: Blob) {
  const close = taking === 'closeup' && scan;
  $('busyText').textContent = close ? 'Adding the close-up…' : 'Reading your ship…';
  show('busy');
  try {
    const form = new FormData();
    form.append('photo', await shrink(photo), 'photo.jpg');
    open(await api<Scan>(close ? `/api/scan/${scan!.id}/closeup` : '/api/scan', form));
  } catch (e) {
    await openCamera(taking);
    fail((e as Error).message);
  }
}
$('shutter').addEventListener('click', async () => {
  const photo = await camera.take();
  if (photo) void send(photo); else fail('The camera isn’t ready yet. Try again in a moment.');
});
$<HTMLInputElement>('pick').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  input.value = '';
  if (file) void send(file);
});

// Pictures from the computer

$<HTMLInputElement>('deskPick').addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  input.value = '';
  if (file) void send(file);
});
$('deskPick').addEventListener('cancel', () => { if (taking === 'closeup' && scan) { taking = 'ship'; show('check'); draw(); } });

/** Takes a pasted or dropped picture as a new drawing. */
function receive(data: DataTransfer | null) {
  if (!$('busy').hidden) return;
  const file = [...(data?.files ?? [])].find((f) => f.type.startsWith('image/'));
  if (!file) return fail('That isn’t a picture. Copy the drawing itself or a screenshot of it, or choose the file.');
  $('error').hidden = true;
  taking = 'ship';
  void send(file);
}
document.addEventListener('paste', (e) => {
  // Text pasted into the name stays text.
  if (e.target instanceof HTMLInputElement && e.target.type !== 'file' && !e.clipboardData?.files.length) return;
  e.preventDefault(); receive(e.clipboardData);
});
let over = 0;
const hover = (n: number) => { over = Math.max(0, n); $('dropHere').hidden = !over; };
document.addEventListener('dragenter', (e) => { e.preventDefault(); hover(over + 1); });
document.addEventListener('dragleave', () => hover(over - 1));
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => { e.preventDefault(); hover(0); receive(e.dataTransfer); });
if (/Mac/.test(navigator.platform)) $('keys').textContent = '⌘V';

$('copyPaper').addEventListener('click', async () => {
  const button = $('copyPaper');
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': fetch('/squared-paper.png').then((r) => r.blob()) })]);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy it'; }, 2000);
  } catch { fail('This browser won’t copy pictures. Download the squared paper instead.'); }
});

$('cancel').addEventListener('click', () => { if (scan) { show('check'); draw(); } });

// Checking the blocks

function open(s: Scan) {
  scan = s;
  s.blocks.push(...s.unread.map((b) => ({ ...b, type: null, sure: 0 })));
  picked = null; finding = false;
  $<HTMLImageElement>('picture').src = `/api/scan/${s.id}/page.jpg?v=${s.version}`;
  $('overlay').setAttribute('viewBox', `0 0 ${s.columns} ${s.rows}`);
  show('check');
  fit();
  draw();
}

/** The page around the ship, large enough that a one-square block can still be tapped. */
function fit() {
  if (!scan) return;
  const bs = scan.blocks, x0 = Math.min(...bs.map((b) => b.x)), x1 = Math.max(...bs.map((b) => b.x + b.w)), y0 = Math.min(...bs.map((b) => b.y));
  const square = Math.min(44, Math.max(17, $('paper').clientWidth / (x1 - x0 + 2)));
  $('page').style.width = `${square * scan.columns}px`;
  $('page').style.height = `${square * scan.rows}px`;
  $('paper').scrollTo((x0 - 1) * square, (y0 - 2) * square);
}

const unsure = (b: Found) => !b.fixed && (b.type === null || (b.blocked && hasBarrel(b.type)) || b.sure < scan!.sureLimit);

function draw() {
  if (!scan) return;
  const rect = (b: Box, cls: string) => `<rect class="${cls}" x="${b.x + 0.06}" y="${b.y + 0.06}" width="${b.w - 0.12}" height="${b.h - 0.12}" rx="0.15"/>`;
  // Two grips to drag, just outside opposite corners of the picked block.
  const size = scan.columns / $('page').clientWidth, grip = (id: string, x: number, y: number) => `<circle class="grip" cx="${x}" cy="${y}" r="${9 * size}"/><circle class="hold" data-grip="${id}" cx="${x}" cy="${y}" r="${24 * size}"/>`;
  const block = (b: Found, cls: string) => {
    if (!b.type || !SHAPES[b.type]) return rect(b, cls);
    const has = cellsOf(b), on = (x: number, y: number) => has.some(([p, q]) => p === x && q === y);
    const lines = has.map(([x, y]) => (on(x, y - 1) ? '' : `M${x} ${y}h1`) + (on(x, y + 1) ? '' : `M${x} ${y + 1}h1`) + (on(x - 1, y) ? '' : `M${x} ${y}v1`) + (on(x + 1, y) ? '' : `M${x + 1} ${y}v1`)).join('');
    return `<g class="${cls}"><path class="area" d="${has.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')}"/><path class="edge" d="${lines}"/></g>`;
  };
  $('overlay').innerHTML = scan.blocks.map((b) => block(b, `b ${b === picked ? 'picked' : unsure(b) ? 'unsure' : b.fixed ? 'fixed' : ''}`)).join('')
    + scan.blurry.map((b) => rect(b, 'blurry')).join('')
    + (picked ? grip('start', picked.x - 7 * size, picked.y - 7 * size) + grip('end', picked.x + picked.w + 7 * size, picked.y + picked.h + 7 * size) : '');
  const open = scan.blocks.filter(unsure).length, n = scan.blocks.length;
  $('count').textContent = `${n} block${n === 1 ? '' : 's'}`;
  $('blur').hidden = !!picked || !(scan.blurry.length || scan.small);
  $('blur').querySelector('span')!.textContent = scan.blurry.length ? 'Part of the photo is blurry.' : 'The ship is small in the photo, so blocks may be missing.';
  $('closeup').textContent = scan.blurry.length ? 'Take a close-up' : 'Move closer';
  $('ask').textContent = open ? `${open === 1 ? 'One block is' : `${open} blocks are`} hard to read.` : 'Tap a block to change it.';
  $('next').hidden = !open;
  $('next').textContent = open === 1 ? 'Check it' : 'Check them';
  $('save').hidden = open > 0 || !n;
  $('done').hidden = !!picked; $('edit').hidden = !picked;
}

/** The size each block is shown at. A box of another size can mean another weapon, so these are the original sizes. */
const ICON: Partial<Record<BlockType, [number, number]>> = {
  turnEngine: [2, 1], neutron: [1, 4], pulse: [1, 2], shotgun: [2, 3], laser: [1, 3], lightning: [1, 1], rocket: [1, 3], missile: [1, 2], missiles: [2, 1], acid: [3, 2], plasmaWeb: [1, 4],
};
const icon = (type: BlockType, mark?: 1 | 2) => {
  const [w, h] = ICON[type] ?? (SHAPES[type] ? [SHAPES[type][0].length, SHAPES[type].length] : [2, 2]);
  const lines = penStrokes({ id: '', name: '', role: '', hull: [], blocks: [{ type, x: 0, y: 0, w, h, mark }] }, 3).slice(1);
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${lines.filter((s) => s.points.length > 1).map((s) => `<path d="M${s.points.map((p) => p.map((n) => n.toFixed(2)).join(' ')).join('L')}" stroke-width="${s.width * 1.1}"/>`).join('')}</svg>`;
};

function pick(b: Found | null) {
  picked = b;
  draw();
  if (!b || !scan) return;
  $('editTitle').textContent = b.type ? NAMES[b.type] : 'What is this?';
  const covered = !!b.blocked && !!b.notch && hasBarrel(b.type);
  $('editNote').textContent = covered ? 'The hull covers its notch, so it can’t fire. Redraw the hull behind the notch, or choose Forward.'
    : `${b.w} by ${b.h} squares${b.type && unsure(b) ? ', not sure' : ''}. Drag the red dots to resize.`;
  $('fires').hidden = !hasBarrel(b.type);
  for (const o of $('fires').querySelectorAll('button')) o.setAttribute('aria-pressed', String(Number(o.dataset.notch) === (b.notch ?? 0)));
  $('keep').hidden = !b.type;
  // Likely answers first.
  const first = [b.type, ...(b.guesses ?? [b.other])].filter((t): t is BlockType => !!t);
  $('types').innerHTML = [...new Set([...first, ...TYPES])].map((t) => `<button class="type" data-type="${t}" aria-pressed="${t === b.type}">${icon(t)}${NAMES[t]}</button>`).join('');
  $('edit').scrollTop = 0;
  const img = $<HTMLImageElement>('picture'), c = $<HTMLCanvasElement>('zoom'), g = c.getContext('2d')!, side = Math.max(b.w, b.h) + 0.8, k = img.naturalWidth / scan.columns;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  const zoom = () => { if (picked === b) g.drawImage(img, (b.x + b.w / 2 - side / 2) * (img.naturalWidth / scan!.columns), (b.y + b.h / 2 - side / 2) * (img.naturalWidth / scan!.columns), side * (img.naturalWidth / scan!.columns), side * (img.naturalWidth / scan!.columns), 0, 0, c.width, c.height); };
  if (img.complete && k) zoom(); else img.addEventListener('load', zoom, { once: true });
  const square = $('page').clientWidth / scan.columns, area = $('paper');
  area.scrollTo({ left: (b.x + b.w / 2) * square - area.clientWidth / 2, top: (b.y + b.h / 2) * square - area.clientHeight / 2 });
}

/** After an answer, go straight to the next block that needs one. */
const next = () => pick(scan!.blocks.find(unsure) ?? null);
$('next').addEventListener('click', next);

$('types').addEventListener('click', (e) => {
  const t = (e.target as Element).closest<HTMLElement>('[data-type]')?.dataset.type as BlockType | undefined;
  if (!t || !picked) return;
  const asked = unsure(picked);
  // A block with its own shape takes its original size.
  const shape = SHAPES[t];
  if (shape && (picked.w !== shape[0].length || picked.h !== shape.length)) {
    // The box may be only part of the block, so try every place that touches it and keep the one that covers most of it.
    const w = shape[0].length, h = shape.length, was = picked, before = cellsOf({ ...was, type: 'reactor' });
    let box: Found | null = null, most = 0;
    for (let y = was.y - h + 1; y < was.y + was.h; y++) for (let x = was.x - w + 1; x < was.x + was.w; x++) {
      const at = { ...was, type: t, x, y, w, h };
      if (x < 0 || y < 0 || x + w > scan!.columns || y + h > scan!.rows || scan!.blocks.some((b) => b !== was && overlaps(b, at))) continue;
      const covers = cellsOf(at).filter(([p, q]) => before.some(([i, j]) => i === p && j === q)).length;
      if (covers > most) { most = covers; box = at; }
    }
    if (!box) return fail(`${NAMES[t]} doesn’t fit here. It covers ${w} by ${h} squares.`);
    Object.assign(picked, box);
  }
  if (t === 'pulsar') picked.mark = 2; else delete picked.mark;
  picked.type = t; picked.fixed = true;
  if (asked) next(); else pick(null);
});
$('fires').addEventListener('click', (e) => {
  const n = (e.target as Element).closest<HTMLElement>('[data-notch]')?.dataset.notch;
  if (n === undefined || !picked) return;
  picked.notch = Number(n) as -1 | 0 | 1; picked.blocked = false;
  pick(picked);
});
$('keep').addEventListener('click', () => { if (!picked) return; const asked = unsure(picked); picked.fixed = true; if (asked) next(); else pick(null); });
$('remove').addEventListener('click', () => { if (!picked || !scan) return; const asked = unsure(picked); scan.blocks = scan.blocks.filter((b) => b !== picked); if (asked) next(); else pick(null); });

const overlaps = (a: Found, b: Found) => {
  const used = new Set(cellsOf(a).map(String));
  return cellsOf(b).some((c) => used.has(String(c)));
};
const square = (e: PointerEvent | MouseEvent) => {
  const r = $('overlay').getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * scan!.columns, y: ((e.clientY - r.top) / r.height) * scan!.rows };
};

$('overlay').addEventListener('click', async (e) => {
  if (!scan || finding || dragged) return;
  const at = square(e), hit = scan.blocks.find((b) => cellsOf(b).some(([x, y]) => Math.floor(at.x) === x && Math.floor(at.y) === y)) ?? null;
  if (hit || picked) return pick(hit === picked ? null : hit);
  // Nothing was read here, so the player is pointing at a missed block. The computer looks for the box around the finger.
  const s = scan;
  finding = true;
  try {
    const { guesses, ...box } = await api<Box & { guesses: BlockType[]; notch: -1 | 0 | 1; blocked: boolean }>(`/api/scan/${s.id}/box`, { ...at, blocks: s.blocks.map(({ type, x, y, w, h }) => ({ type, x, y, w, h })) });
    if (scan !== s) return;
    const b: Found = { ...box, type: null, sure: 0, guesses };
    s.blocks.push(b);
    pick(b);
  } catch (err) { fail((err as Error).message); } finally { finding = false; }
});

let drag: { id: number; grip: string; from: Box } | null = null, dragged = false;
$('overlay').addEventListener('pointerdown', (e) => {
  dragged = false;
  const grip = (e.target as Element).getAttribute('data-grip');
  if (!grip || !picked) return;
  e.preventDefault();
  drag = { id: e.pointerId, grip, from: { ...picked } };
  $('overlay').setPointerCapture(e.pointerId);
});
$('overlay').addEventListener('pointermove', (e) => {
  if (!drag || !picked || !scan || e.pointerId !== drag.id) return;
  dragged = true;
  const p = square(e), f = drag.from, start = drag.grip === 'start';
  const lo = (v: number, end: number) => Math.max(0, end - 12, Math.min(end - 1, Math.round(v))), hi = (v: number, from: number, most: number) => Math.min(most, from + 12, Math.max(from + 1, Math.round(v)));
  const x0 = start ? lo(p.x, f.x + f.w) : f.x, y0 = start ? lo(p.y, f.y + f.h) : f.y;
  const x1 = start ? f.x + f.w : hi(p.x, f.x, scan.columns), y1 = start ? f.y + f.h : hi(p.y, f.y, scan.rows);
  const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  if (scan.blocks.some((b) => b !== picked && overlaps(b, { ...picked!, ...box }))) return;
  Object.assign(picked, box);
  draw();
});
for (const end of ['pointerup', 'pointercancel']) $('overlay').addEventListener(end, () => { if (drag && picked) { drag = null; pick(picked); } });

$('retake').addEventListener('click', () => void openCamera('ship'));
$('closeup').addEventListener('click', () => void openCamera(scan?.blurry.length ? 'closeup' : 'ship'));
$('turn').addEventListener('click', async () => {
  $('busyText').textContent = 'Turning the page…';
  show('busy');
  try { open(await api<Scan>(`/api/scan/${scan!.id}/turn`, {})); } catch (e) { show('check'); fail((e as Error).message); }
});

// The finished ship

$('save').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('save').querySelector('button')!;
  button.disabled = true;
  try {
    const blocks = scan!.blocks.map(({ type, x, y, w, h, mark, notch, blocked }) => ({ type, x, y, w, h, mark, notch, blocked: !!notch && blocked }));
    ready(await api<ShipDesign>(`/api/scan/${scan!.id}/ship`, { blocks, session, name: $<HTMLInputElement>('name').value }));
  } catch (err) { fail((err as Error).message); }
  button.disabled = false;
});

function ready(d: ShipDesign) {
  const s = shipStats(d);
  const time = (n: number) => (Number.isFinite(n) ? `${n < 10 ? n.toFixed(1) : Math.round(n)} s` : 'never');
  $('readyName').textContent = d.name;
  $('card').innerHTML = shipSvg(d);
  // The doc's idea of a simple card: what the paper couldn't show.
  const rows = [['Fires for', s.fireCost ? time(s.fireSeconds) : 'no guns'], ['Refills in', time(s.refillSeconds)], ['Armour', `${Math.round(s.armour)}`],
    ['Shield', `${Math.round(s.shield)}`], ['Top speed', s.topSpeed.toFixed(1)], ['Blocks', `${(d.blocks as Block[]).length}`]];
  $('stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('deskToo').textContent = session ? 'It’s on your computer too.' : '';
  $<HTMLAnchorElement>('fly').href = `/game?ship=${encodeURIComponent(d.id)}`;
  show('ready');
}
$('another').addEventListener('click', () => { $<HTMLInputElement>('name').value = ''; void openCamera('ship'); });

// The computer's side: show the code, then wait for the ship

async function desk(again = false) {
  // A fresh code must not interrupt someone who is checking a drawing here.
  if (!again) show('desk');
  try {
    const s = await api<{ session: string; url: string; qr: string }>('/api/session', {});
    $('qr').innerHTML = s.qr;
    $('link').textContent = s.url;
    $('certNote').hidden = !s.url.startsWith('https');
    let seen: string | null = null;
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 1500));
      let ship: string | null;
      try { ship = (await api<{ ship: string | null }>(`/api/session/${s.session}`)).ship; } catch (e) { if (/expired/.test((e as Error).message)) return void desk(true); continue; }
      if (!ship || ship === seen) continue;
      seen = ship;
      const d = await api<ShipDesign>(`/api/ships/${ship}`);
      $('arrived').textContent = `${d.name} has arrived.`;
      $<HTMLAnchorElement>('deskFly').href = `/game?ship=${encodeURIComponent(ship)}`;
      $('deskFly').hidden = false;
    }
  } catch (e) { fail((e as Error).message); }
}

if (phone) void openCamera('ship'); else void desk();
