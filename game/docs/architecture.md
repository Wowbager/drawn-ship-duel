# How the game is built

Read this before changing anything. The look is described in [the visual design guide](../../docs/visual-design.md).

## Layers

| Folder | What | May import |
|---|---|---|
| `src/core/` | Rules: ships, battle, computer pilots, campaign, ready-made ships. No browser, no pictures, repeatable from a seed | Only `src/core/` |
| `src/paper/` | Pen drawings of ships and symbols, as SVG | `core` |
| `src/view/` | The battle picture (PixiJS) and the hull painter `src/view/hull/` (plain canvas) | `core`, `paper` |
| `src/share/` | Ships as links, QR codes and files | `core` |
| `src/app/` | Router, storage, screens, styles | Everything |
| `server/` | Python: serves the game, reads photos of drawings | Nothing from `src` |

`tests/architecture.test.ts` enforces this table. PixiJS is loaded only when a battle starts.

## One source of truth: the drawing

A ship is stored as what is on the paper: outlines, and boxes with a symbol, a size and maybe a notch (`core/ship/design.ts`). Everything else is worked out:

- **Which part a box is:** `partOf` in `core/ship/parts.ts`, from symbol, size and side
- **What the ship can do:** `shipStats` in `core/ship/stats.ts`, including whether a side weapon is covered by its own ship
- **What is wrong with it:** `problems` in `core/ship/problems.ts`

So paper, scanner, editor, links and battle can't disagree. Never store a worked-out value in a design.

Anything from outside goes through `parseDesign`. It checks everything and upgrades older formats. Changing the format means a new `VERSION`, a step in `upgrade`, and a test with a saved ship of the old version.

## Battle

`core/battle/types.ts` is the contract: `BattleSetup` goes in, `BattleState` comes out, `BattleEvent`s say what just happened. The engine runs at a fixed `STEP`; the screen draws in between. The view never changes the state. Ships only change through `controls`.

Modes (campaign, quick battle, intro) hand the battle screen a `BattleRequest`. The battle screen knows nothing about modes, and modes know nothing about each other.

## Price

`core/campaign/price.ts` gives a ship its price from its firepower and toughness. The weights were fitted to about 28,000 fights between random fleets. `tests/core/bred-ships.json` holds ships the computer bred to get the most out of their points; a test checks that none of the rocket ships among them beats everything of the same price. After changing a weapon or the pilots, run `npm run balance` and that test.

## Ship classes

**Not used by any screen yet; the campaign still uses the price above.** `core/ship/classes.ts` gives every weapon and defence field 3 points and every other field 1. A class limits those points and the size of single blocks, and all its ships cost the same fleet points. Which weapon stands on a field doesn't count, so strong weapons have to be held back by materials. After changing parts, weapons, pilots or limits, run `npm run balance:classes`; `tools/builds.ts` makes the ships for it.

`tools/samples/` has one good ship per class, each using all its points. What computer pilots showed with ships of equal points:

- Rockets and missiles are held back by being shot down. Pulse cannons and pulsars do that well; shotguns, neutron cannons and lightning do not.
- One small booster helps a scout. In larger ships boosters only pay when the ship has energy fields to feed them.
- One weapon of two fields is enough for a scout. One of a single field is not.

## Computer pilots

`core/battle/pilot.ts` flies a ship. `pilot/plan.ts` tries out some 30 to 60 moves for the next second and a half, reckons the damage dealt and taken, and takes the best. For ships with front weapons it starts from the usual way of flying, `strafe` in `pilot/moves.ts`, and only leaves it for something clearly better. Ships with bubbles use `press`. In large fights it tries fewer moves, because of phones. After changing it, let new and old pilots fight each other in the same ships, and run `npm run balance:classes`. What to stay away from is in `danger.ts`, whom to go for in `target.ts`, when to fire in `fire.ts`. A pilot sees only what the state shows everyone.

## Server API

The server only knows symbols and squares, never weapons or rules. Errors are `{"detail": "words for the player"}`.

| Call | Gives |
|---|---|
| `GET /api/info` | `ServerInfo` |
| `POST /api/scans` (form field `photo`) | `Scan` |
| `POST /api/scans/{id}/closeup?v=` (form field `photo`) | `Scan`, with `shift`: how far everything moved because the page grew at the left and the top |
| `POST /api/scans/{id}/turn?v=` | `Scan`, a quarter turn clockwise |
| `GET /api/scans/{id}/page.jpg?v=` | The straightened page |
| `POST /api/scans/{id}/box?v=` `{x, y, taken: Box[]}` | `Found`, the box around a tapped point |
| `POST /api/scans/{id}/hull?v=` `{blocks: Box+symbol[]}` | `{hull}` in page squares, after corrections |
| `POST /api/handoffs` | `{id, url, qr}`: a computer waiting for a ship from a phone. `url` opens `#/draw?to={id}` |
| `PUT /api/handoffs/{id}` `{ship, picture?}` | The phone delivers; the ship is passed on unread |
| `GET /api/handoffs/{id}` | `{ship: null}` until it arrives |

`v` is the `version` of the page the browser shows. A turn or a close-up makes a new version and leaves the one before alone, so a player who stops waiting can go on with the page on the screen. The last three used are kept; for any other the answer is 409, and the browser treats that like 404: the player's blocks stay, only the drawn outline can't be followed any more.

One photo at a time is read for each address. 429 and 503 carry `Retry-After`; up to five seconds means "stand in line", and the browser does so by itself.

```ts
type Scan = { id: string; version: string; columns: number; rows: number; blocks: Found[]; unread: Box[]; blurry: Box[]; small: boolean; sureLimit: number; shift?: { x: number; y: number } };
type Found = Box & { symbol: SymbolId; side?: 'left' | 'right'; sure: number; guesses: SymbolId[] };
```

## How to add things

**A weapon:** numbers in `core/ship/weapons.ts`, an entry in `PARTS`, a rule in `partOf` (a new size of an existing symbol if possible), its looks in `src/view/effects/`, a test. A new way of working is a new `kind` of spec with one behaviour in `core/battle/weapons/`.

**A symbol:** `SYMBOLS` in `design.ts`, strokes in `src/paper/`, made-up drawings in `server/scanner/symbols.py`, retrain, and check it against all others.

**A system:** an entry in `PARTS`. Its `group` decides the hull surface.

**A mode:** a screen that builds a `BattleRequest`.

**A goal** (capture, unload): a new kind of `Goal`, its rule in `core/battle/goals.ts`, its picture in `src/view/`.

**A screen:** a `Route`, a function in `src/app/screens/`, a line in the router.

## Code style

TypeScript that Node runs directly: no enums, no parameter properties, `.ts` in imports. Short files with one purpose. Data over special cases. Comments say why, not what. Words for players are short and plain. No code or pictures from other games.
