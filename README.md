# Drawn ship duel

First demo of the drawn spaceship game: three ships, typed in by hand from the paper drawings.

- `npm install`, then `npm run dev` to play while editing
- `npm run build` makes one self-contained page, `dist/index.html`
- `npm test` checks the rules
- `npm run balance` runs 300 computer fights of ship 1 against ship 2; `npm run balance 100 3 1,1,2` sends ship 3 against two of ship 1 and one ship 2; add a width and height to try another page size
- `npm run campaign` runs computer fights on all five stars, with fleets a player could bring

## Star map

Five stars, two factions. Winning a star teaches a family of symbols and adds fleet points. Blocks with unlearned symbols are dead weight, drawn faintly.

- `src/campaign/rules.ts`: the stars, symbol families, fleet points and what a ship costs
- `src/campaign/enemies.ts`: the six enemy ships, left half only
- `src/campaign/map.ts`: the map screen. Progress and scanned ships are kept in the browser, separately for each address the game is opened from

## How battles look

Menus are paper; battles are in space. The drawing is plated over when a fight starts, and holes shot in the plating show its symbols again. Energy shield blocks light up the outline of the whole ship. Round bubbles only ever come from pulsars. The pen colour becomes the paint: see `LIVERY` in `src/game/render.ts`.

Adding a weapon, component or objective? Read [the visual design guide](docs/visual-design.md) first. It describes the look we are moving to, which is not all in the game yet.

## Scanner

Turns a photo of a ship drawn on squared paper, or on a squared canvas on a screen, into a ship you can fly.

- Set up once, in `scanner/`: `python3 -m venv .venv`, then `.venv/bin/pip install -r requirements.txt`
- `npm run build`, then `npm run scan`: on this computer open http://localhost:8444, then scan the QR code with a phone on the same Wi-Fi. The game alone is at http://localhost:8444/game
- Drawing on the computer? On the same page, press Ctrl+V with the drawing copied, drop the file, or choose it. No phone needed
- The phone warns once about the certificate, because this computer makes its own. `npm run scan -- --http` avoids that, but then has no live camera hints
- On Windows with WSL, the phone can't connect until Windows lets it in. Run once in PowerShell as administrator, with your own network's address range: `New-NetFirewallHyperVRule -Name ShipScanner -DisplayName "Ship scanner" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 8443 -RemoteAddresses 192.168.1.0/24 -Action Allow`
- In `scanner/`: `.venv/bin/python scan.py --test` compares the three photos with the typed ships, `stress.py` repeats that with tilted, dim, blurry and sideways versions, `screen.py` with photos of a screen, `stylus.py` with made-up stylus drawings, `drawings.py` with the sheets in `scanner/drawings/`, and `symbols.py` trains the symbol reader again from made-up drawings

### Symbols

Box sizes are width x height. A weapon letter can be written once, or once in every square.

| Draw | Block |
|---|---|
| ↑ in 1x2 / 2x1 / 1x3 | Guided rocket / four small guided rockets / unguided heavy rocket |
| C in 1x2 / 1x3 / 1x4 | Pulse cannon / neutron cannon / long neutron cannon |
| C in 2x3, plain / with a notch on the side | Neutron cannon / shotgun that fires to that side |
| L in 1x1 / 2x2 / 1x3 | Lightning mk3 / laser beam / laser cannon |
| S in 2x2 / 3x2 / 1x4 | Pulsar mk2 / acid rocket / large plasma web |
| Square with a diamond inside / diamond with a square inside | Energy shield / reactive armour |
| 4 circles / * / circular arrow | Shield generator / more damage / automatic reloader |
| Plus shape with joined dots / 2x3 step shape with a U-arrow | Antimatter reactor / range extender |

Any gun with a notch on its left or right side fires to that side, and the hull must not cover the notch. M still reads as the first demo's unguided rocket.

| Where | What |
|---|---|
| `src/ships/*.json` | The ships: hull outlines and blocks, in paper squares, nose up |
| `src/sim/tuning.ts` | The numbers to change while balancing |
| `src/sim/design.ts` | Turns blocks into ship stats, for any box size |
| `src/sim/world.ts` | Flight, energy, shields, weapons, damage, any number of ships. No graphics, repeatable from a seed |
| `src/sim/ai.ts` | The computer pilots |
| `src/scan/` | The phone page: camera, checking blocks, and the QR code for desktop |
| `scanner/page.py` | Straightens the photo with the printed grid, and separates pen from paper |
| `scanner/boxes.py`, `shapes.py`, `symbols.py` | Finds the boxes, notches and hull, and reads the symbols |
| `scanner/scan.py`, `server.py` | Photo to ship, and the server the phone talks to |
| `src/game/plating.ts` | Builds a ship's metal plating, its cutaway and its shield glow from the drawing. `detail` decides what each block looks like |
| `src/game/render.ts`, `space.ts` | The battle: ships, damage, shots, explosions, stars (PixiJS) |
| `src/game/` | Pen-style drawing, controls and menus |

All code and drawings are original. Block and weapon values started from Event Horizon's published data and are meant to be retuned.
