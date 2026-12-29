# How the game is built

Read this before changing anything. The look is described in [look.md](look.md).

## Layers

| Folder | What | May import |
|---|---|---|
| `src/core/` | Rules: ships, battle, computer pilots, campaign, ready-made ships. No browser, no pictures, repeatable from a seed | Only `src/core/` |
| `src/paper/` | Line drawings of ships and symbols, as SVG | `core` |
| `src/view/` | The battle picture (PixiJS) and the hull painter `src/view/hull/` (plain canvas) | `core`, `paper` |
| `src/share/` | Ships as links, QR codes and files | `core` |
| `src/sound/` | Everything that can be heard, made from tones and noise. `heard.ts` turns battle events into sounds, `recipes.ts` says what each sounds like | `core` |
| `src/app/` | Router, storage, screens, styles | Everything |
| `server/` | Python: serves the game, reads photos of drawings | Nothing from `src` |

`tests/architecture.test.ts` enforces this table. PixiJS is loaded only when a battle starts.

## One source of truth: the drawing

A ship is stored as what is on the paper: outlines, and boxes with a symbol, a size and, for weapons, a direction (`core/ship/design.ts`). Everything else is worked out:

- **Which part a box is:** `partOf` in `core/ship/parts.ts`, from symbol and size. `sizeProblem` says when a box is too small for its symbol
- **What a weapon of this size does:** `weaponOf`. Never read `partInfo(part).weapon.spec` for a real box: that is the original's size
- **Where a weapon may point:** `core/ship/aiming.ts`. Aiming units have power, turned weapons need it, and with too little all of them fire forward
- **What the ship can do:** `shipStats` in `core/ship/stats.ts`, including whether a turned weapon is covered by its own ship
- **What is wrong with it:** `problems` in `core/ship/problems.ts`

So paper, scanner, editor, links and battle can't disagree. Never store a worked-out value in a design.

`src/core/ship/even.ts` makes both sides of a hull the same where the boxes are mirrored. Corners near a line of the paper go onto it, all others stay where they were drawn. It runs after a scan and from the shipyard's More, on the design alone, so it needs no server. `tests/core/drawn-hulls.json` holds the three real drawings as the scanner reads them.

A mission travels in the address (`#/ready/gate1`), never through memory, so two screens or two tabs can't mean different fights.

Anything from outside goes through `parseDesign`. It checks everything and upgrades older formats. Changing the format means a new `VERSION`, a step in `upgrade`, and a test with a saved ship of the old version.

## Battle

`core/battle/types.ts` is the contract: `BattleSetup` goes in, `BattleState` comes out, `BattleEvent`s say what just happened. The engine runs at a fixed `STEP`; the screen draws in between. The view never changes the state. Ships only change through `controls`.

Ships that touch are the business of `collisions.ts`: it uses the real outlines, enemies bounce, turn and get hurt (`TUNING.ram`), friends only push each other aside. No weapon touches its own side.

Modes (campaign, quick battle, test flight, intro) hand the battle screen a `BattleRequest`. The battle screen knows nothing about modes, and modes know nothing about each other.

## Screens and the two games

| Part | Campaign | Quick battle | Both |
|---|---|---|---|
| Screens in `src/app/screens/` | `campaign` (star map), `ready` (who flies), `shipyard` (the hangar), `storage` | `quick`, `hangar` | `home`, `intro`, `editor`, `draw`, `receive`, `guide`, `battle` |
| Logic without a page | `src/app/campaign/` | `src/app/quick/` | `src/app/ships/`, `pieces.ts` (windows, bars, buttons), `flight.ts` (living ships), `materials.ts` |

The first two columns never import each other, and quick battle never imports `core/campaign` or `core/economy`; `tests/architecture.test.ts` checks it. Every saved ship has a `place`, `campaign` or `quick`. Moving means copying: `store.copyShip`.

## Rules of the campaign

[design.md](design.md) says what they are for. All of it is plain functions without a page:

- `core/ship/classes.ts`: field types, points, classes. After changing parts, weapons, pilots or limits, run `npm run balance:classes`.
- `core/ship/modifiers.ts`: what earns a modifier and what it does. `npm run balance:modifiers`.
- `core/ship/cheatsheets.ts`: field counts that work well for each class.
- `core/economy/materials.ts`: what every part costs. `core/economy/yard.ts`: build, refit, scrap. Each gives a `Deal`, the new bank and the new build, which `store.settle` saves.
- `core/campaign/missions.ts`: the map, only data. `core/campaign/progress.ts`: what is open, who waits there, what a win brings. `npm run balance:campaign` plays the whole campaign with computer pilots.

A saved campaign ship holds a plan (`design`, `mods`) and what was built from it (`build`). Only `build` flies.

`content/index.ts` has the ready-made plans, the classic ships for quick battles, and the enemies with their faction. An enemy with `mods` brings that modifier into missions and quick battles; its level comes from its shape, as for any ship.

`tools/samples/` has one ship per class that uses all its points, for tests and comparisons. What computer pilots showed at equal points:

- What projectiles do to each other is one rule in `core/battle/weapons/projectiles.ts`. Every projectile weapon says in its spec whether its `body` is `physical` (rockets, missiles) or `energy` (shells, webs on their way, torpedoes). Two enemy projectiles collide unless both are energy. Beams, bubbles, clouds and explosions ask `vulnerable`, which is only true for physical ones. A new weapon needs no rule of its own.
- Rockets and missiles are held back by being shot down, and by each other.
- One small booster helps a scout. In larger ships boosters only pay when the ship has energy fields to feed them.
- One weapon of two fields is enough for a scout. One of a single field is not.

## Computer pilots

`core/battle/pilot.ts` flies a ship. `pilot/plan.ts` tries out some 30 to 60 moves for the next second and a half, reckons the damage dealt and taken, and takes the best. For ships with front weapons it starts from the usual way of flying, `strafe` in `pilot/moves.ts`, and only leaves it for something clearly better. Ships with bubbles use `press`. In large fights it tries fewer moves, because of phones. After changing it, let new and old pilots fight each other in the same ships, and run `npm run balance:classes`. What to stay away from is in `danger.ts`, whom to go for in `target.ts`, when to fire in `fire.ts`. `webs.ts` is about plasma webs: `plan.ts` counts time in one as a loss, ways of flying that don't plan take a detour, and nobody fires a rocket that a web would stop. `friends.ts` keeps allies apart: every pilot follows where its closest friends are steering and counts coming too near as a loss. `tactics.ts` is for groups that are slower than their enemy: they spread into a net, go to where it will be, and close in together. An enemy that comes at them is met head-on instead. How wide the net is, how far it thinks ahead and whether the first wait for the last depends on the skill: against a fast ship that only runs, hard groups got it in 40 seconds in two of three fights, normal ones in one of four, easy ones hardly ever. A pilot sees only what the state shows everyone. `BattleSetup.skill` makes a side easier to beat: it holds its fire part of the time, thinks more slowly and has a less steady hand, and on `easy` it doesn't plan ahead.

## Server API

The server only knows symbols and squares, never weapons or rules. Errors are `{"detail": "words for the player"}`.

| Call | Gives |
|---|---|
| `GET /api/info` | `ServerInfo` |
| `POST /api/scans` (form field `photo`) | `Scan` |
| `POST /api/scans/{id}/closeup?v=` (form field `photo`) | `Scan`, with `shift`: how far everything moved because the page grew at the left and the top |
| `POST /api/scans/{id}/turn?v=` | `Scan`, a quarter turn clockwise |
| `POST /api/scans/{id}/squares?v=` `{scale: 1 or 2}` | `Scan`, read again with one or with 2 by 2 printed squares as a square of the ship |
| `GET /api/scans/{id}/page.jpg?v=` | The straightened page |
| `POST /api/scans/{id}/box?v=` `{x, y, taken: Box[]}` | `Found`, the box around a tapped point |
| `POST /api/scans/{id}/boxes?v=` `{boxes: Box[], taken: Box+symbol[]}` | `{boxes: Found[]}`: one or two boxes read again, after the player changed their size or place, split or joined them |
| `PUT /api/scans/{id}/result?v=` `{blocks, hull}` | What the player made of the scan. Kept to find mistakes of the scanner, see `server/README.md` |
| `POST /api/scans/{id}/hull?v=` `{blocks: Box+symbol[]}` | `{hull}` in page squares, after corrections |
| `POST /api/handoffs` | `{id, url, qr}`: a computer waiting for a ship from a phone. `url` opens the scanner page, `scan.html#{id}`. The game adds what the player owns, the help page to open and the chosen list after the id, separated by dots, and draws the code itself (`draw/means.ts`). Nothing after the # reaches the server |
| `PUT /api/handoffs/{id}` `{ship, picture?, other?}` | The phone delivers; the ship is passed on unread. Up to 8 wait until the computer collects them one by one |
| `GET /api/handoffs/{id}` | `{ship: null}` until it arrives |
| `POST /api/bugs` `{text, kind?, state?, screenshot?, scan?}` | `{}`. A bug report; pictures are JPEGs in base64. Only from the game's own pages, and nothing gives a report back out |

`scale` is how many printed squares lie along one square of the ship. Everything else, `columns` and `rows` too, is in squares of the ship, so only the scanner has to know. `maybe` means that the drawing would make sense with the other size as well: the player is asked. A box with `drawn` lay between the squares of the ship: `x`, `y`, `w`, `h` are always whole, and `drawn` is the place on the paper, with halves.

A doubt is a place that could be one box or two. `now` are the boxes in `blocks`, `or` is the other way to read them; the player is asked.

`v` is the `version` of the page the browser shows. A turn or a close-up makes a new version and leaves the one before alone, so a player who stops waiting can go on with the page on the screen. The last three used are kept; for any other the answer is 409, and the browser treats that like 404: the player's blocks stay, only the drawn outline can't be followed any more.

One photo at a time is read for each address. 429 and 503 carry `Retry-After`; up to five seconds means "stand in line", and the browser does so by itself.

```ts
type Scan = { id: string; version: string; columns: number; rows: number; blocks: Found[]; unread: Box[]; blank?: Box[]; blurry: Box[]; small: boolean; sureLimit: number; scale?: 1 | 2; maybe?: boolean; doubts?: { now: Box[]; or: Found[] }[]; shift?: { x: number; y: number } };
type Found = Box & { symbol: SymbolId; side?: 'left' | 'right'; slant?: boolean; sure: number; guesses: SymbolId[] };
```

## How to add things

**A weapon:** numbers in `core/ship/weapons.ts`, an entry in `PARTS`, a price in `core/economy/materials.ts`, its smallest size in `sizeProblem` and in `LEAST` of `server/scanner/shapes.py` (a test compares them), its looks in `src/view/effects/`, a test. A new way of working is a new `kind` of spec with one behaviour in `core/battle/weapons/`.

**A sound:** a recipe in `src/sound/recipes.ts` and what sets it off in `heard.ts`. A test makes sure that every weapon can be heard.

**A symbol:** its name in `SYMBOLS` in `core/ship/design.ts`, its lines in `src/paper/symbols.ts`, words in `src/app/symbol-words.ts` and the guide, strokes in `server/scanner/pens.py`; then train the scanner again, check that it isn't taken for any other, and make `server/tests/drawings/sheet.png` anew. Links store symbols by number, so new ones go at the end of the list in `share/code.ts`.

**A mission:** an entry in `core/campaign/missions.ts`; then run `npm run balance:campaign`.

**An enemy or a ready-made plan:** a JSON file in `core/content/` and a line in its `index.ts`, with `mods` if it has a modifier.

**Bug reports:** `src/app/report/`. `app.report()` opens the box, and the frame puts its button on every screen. Only the words have to be sent. Everything else is off until the player switches it on, and is shown before it goes. A screen may say more through `report` in its `Screen`: its own `state`, and the `scan` it is about. `state.ts` lists what is sent, and nothing else is. `hide.ts` turns the names and ids of ships into "Ship 1". `picture.ts` copies the page into an SVG to make the screenshot, without photos and without anything marked `data-private`: mark addresses, codes, and canvases with a photo on them. A new kind of problem goes into `KINDS` in both `report/index.ts` and `server/bugs.py`; a test compares them.

**The scanner page:** `scan.html` with `src/app/scanner/main.ts` is what a phone opens with the code on the computer. It only has the drawing guide and the scanner, keeps its things in a database of its own, and forgets a ship once the computer has it. It shares the steps in `src/app/screens/draw/drawing.ts` with the game; `host.ts` there lists what differs. `tests/architecture.test.ts` makes sure that nothing it loads can start the game. The single-file build leaves it out.

**Help and tips:** the rules have no DOM and are tested in `tests/core/ideas.test.ts` and `tests/ships/help.test.ts`. `core/economy/ideas.ts` fills the cheat sheets with parts the player can pay for, says what can be drawn at which size, and compares a drawing with a list. In `draw/`, `help.ts` leads to its four pages (`steps.ts`, `parts.ts`, `lists.ts`, `lesson.ts` for the rules), `chosen.ts` remembers the list, and `means.ts` knows what the player owns. The ships of the lesson are in `core/content/first-ships.ts`; they must scan without questions about gaps. `editor/tips.ts` finds the one change that helps most and returns it as a finished design; `editor/lesson.ts` is the first visit; `editor/coach.ts` puts both on the bench. `app/campaign/next.ts` is the hangar's advice. What was learned is remembered in the store as `learned.draw`, `learned.check` and `learned.yard`, and `tips` is false once they are switched off.

**The camera:** a photo is always a picture of the preview (`draw/camera.ts`). Don't go back to `ImageCapture.takePhoto`: on phones it may switch to another lens and focus anew, so what was sharp on the screen came out blurry. The scanner reads the drawings in `server/tests/photos` as well at 1000 pixels as at full size.

**A system:** an entry in `PARTS`. Its `group` decides the hull surface.

**A mode:** a screen that builds a `BattleRequest`.

**A goal** (capture, unload): a new kind of `Goal`, its rule in `core/battle/goals.ts`, its picture in `src/view/`.

**A screen:** a `Route`, a function in `src/app/screens/`, an address in `address.ts`, and a line in `navigation.ts` and `help.ts`. [navigation.md](navigation.md) has the rules.

## Staying smooth

- **Hulls are painted in the background.** A hull takes from a few dozen to several hundred milliseconds, so screens ask with `hull(...)` in `app/pieces.ts` and show it when it is there. `view/hull/job.ts` does the work without the page, `worker.ts` runs it, and `painters.ts` hands out the jobs, or does them on the page where a browser allows no workers. `renderHull` paints at once and holds everything up: only for what was asked for before.
- **A fight is ready before it is on the page:** `prepare` paints its hulls, `warm` draws once with every shader. An effect with a shader of its own that appears later in a fight needs a `warm`.
- **Sharpness follows the device:** `view/battle/sharpness.ts` draws fewer pixels when pictures take too long, and goes back if that doesn't help.

## Code style

TypeScript that Node runs directly: no enums, no parameter properties, `.ts` in imports. Short files with one purpose. Data over special cases. Comments say why, not what. Words for players are short and plain. No code or pictures from other games.
