> Written for the version before this one. Kept for its background; where it disagrees with [design.md](design.md) or [look.md](look.md), those count.

# Brief for everyone building this version

Read `docs/architecture.md`, `../docs/visual-design.md`, and the contract files: `src/core/ship/*.ts`, `src/core/battle/types.ts`, `src/app/types.ts`, `src/app/store/types.ts`, `src/view/types.ts`, `src/paper/types.ts`.

## The product

A 2D top-down space fight between ships drawn on squared paper. This is the first version that gets shared with other people.

- It must be fully playable without drawing: ready-made ships, and editing copies of them. There is no blank page in the editor; a completely new ship comes from a paper drawing. Drawing is the special part, so it must feel strong too.
- Modes are clearly separate: Home leads to Campaign, Quick battle and Shipyard. A first visit starts with a short playable intro that can be skipped.
- Every ship the player owns, drawn ones included, can be edited later, and the original can always be brought back.
- Ships are shared as links or QR codes. No accounts, no sound, no objectives such as capture the flag yet.
- Scanning works through our Python server, now on the owner's computer and later on a home server. Without the server everything else works.
- Players use phones (touch, both ways up) and computers (keyboard, mouse). Menus are paper, battles are space.
- Words are short and plain. No jargon, no exclamation marks, no em dashes.

## Working together

- The old demo in `..` (`../src`, `../scanner`) is for reference: read it, take over formulas and lessons that were tuned, but write this version properly structured instead of copying files. Never change anything outside `game/`.
- **The owner's own scanner is running on ports 8443 and 8444 from the old folder. Never stop it or use those ports.**
- Only write in your own folders. If a contract file needs changing, send the main conversation a message with the exact change and why; don't change it yourself. Small needs you can solve on your side, solve there.
- Start by creating your exported files with the right signatures and simplest working bodies, so others can build against them. Then fill them in.
- Others are working at the same time. If `tsc` fails in someone else's folder, ignore it.
- Not a git repository. Don't create one, don't commit.
- Browser checks: `~/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell` with `--no-sandbox`, over its DevTools port (Node has WebSocket built in). Close what you start, by its own process id only. Keep scripts for that in your scratch folder, not the project. Look at your screenshots yourself, at 1280x800, 390x844 and 844x390.
- Keep single commands under about a minute; run independent checks side by side.
- Report at the end, in under 300 words: what works and how you checked it, what doesn't or wasn't checked, and anything others need to know. Be exact about failures.

## Who owns what

| Name | Folders | Vite port |
|---|---|---|
| engine | `src/core/battle/` (not `types.ts`), `src/core/campaign/`, `src/core/content/`, `tools/balance.ts`, `tests/core/` | - |
| view | `src/view/`, `tests/view/`, `tools/preview/` | 5302 |
| shipyard | `src/paper/`, `src/share/`, `src/app/screens/{shipyard,editor,receive,guide}/`, `tests/ships/` | 5303 |
| shell | `index.html`, `vite.config.ts`, `public/`, `src/app/` except other people's screens, `tests/app/` | 5304 |
| scanner | `server/`, `src/app/screens/draw/` | 5305, server 8600 |

## Names others rely on

- `src/core/battle/world.ts`: `createBattle(setup: BattleSetup): BattleState`
- `src/core/battle/pilot.ts`: `class Pilot { constructor(state: BattleState, ship: number); think(dt: number): Controls }`
- `src/core/content/index.ts`: `READY_SHIPS: { id: string; role: string; tip: string; design: ShipDesign }[]` (raider, fortress, charger, and more), `ENEMIES`
- `src/core/campaign/rules.ts`: `STARS`, `isOpen`, `fleetPoints`, `learned`, `asleepParts(known): Set<PartId>`, `cost(design)`, `enemyFleet(star): Entrant[]`
- `src/view/index.ts`: `createBattleView: CreateBattleView`. `src/view/hull/index.ts`: `renderHull: RenderHull`
- `src/paper/index.ts`: `shipSvg: ShipSvg`, `blockSvg: BlockSvg`, `symbolStrokes: SymbolStrokes`, `frameFor(designs): Frame`
- `src/share/index.ts`: `encodeShip(design): Promise<string>`, `decodeShip(code): Promise<ShipDesign>`, `shipLink(code, base): string`, `qrSvg(text): string | null`, `readShipFile(file): Promise<ShipDesign>`, `saveShipFile(design): void`
- `src/app/store/index.ts`: `openStore(): Promise<Store>`
- Screens: `src/app/screens/<name>/index.ts` exports `create: ScreenOf<'<name>'>`, for home, intro, campaign, quick, battle, shipyard, editor, receive, guide, draw. Each brings its own CSS file, with every selector under `.screen-<name>`.
- `src/app/ui.ts`: `h(tag, props, ...children)` to build elements; `dialog(...)`, `statsList(design)`. `src/app/styles/base.css`: tokens and shared classes `.sheet`, `.button`, `.button.main`, `.button.quiet`, `.card`, `.count`, `.icon-button`, `.note`
