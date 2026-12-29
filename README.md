# Drawn ship duel

**Draw a spaceship on squared paper, take a photo, and fly it.**

A browser game for computers and phones. What you draw decides how the ship fights: where the engines sit, how large the reactor is, which way the guns point.

**[Play the demo](https://ships.lrnm.eu)**, free and without an account.

| Draw it and take a photo | It becomes a ship | Fight |
|---|---|---|
| ![A photo of a hand-drawn ship with every box recognised](docs/readme/scan.jpg) | ![The same ship finished, with its engines on](docs/readme/ship.jpg) | ![The same ship hitting an enemy with a torpedo](docs/readme/fight.jpg) |

## How it works

1. **Draw** a hull on squared paper and fill it with boxes. A symbol in each box says what it is: reactor, engine, tank, armour, cannon, laser, rockets and more. The game shows you how, step by step.
2. **Take a photo.** The scanner straightens the page and reads the boxes. Where it isn't sure, it asks you.
3. **Fly it** in a campaign where you win materials and build a fleet, or in quick battles with any ship.

No paper at hand? Start with a ready-made ship and change it in the shipyard. Ships can be sent to friends as a link or a QR code.

The demo has the first of three sectors of the campaign, and every ship in quick battle.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.18 or newer and Python 3.12 or newer. On Windows, use WSL.

```bash
git clone https://github.com/Wowbager/drawn-ship-duel.git
cd drawn-ship-duel/game2
npm install
npm run build        # the whole campaign; build:demo makes the demo
npm run serve        # the game and the photo scanner
```

It prints an address for this computer and a code to scan with a phone on the same network. To put it on a server, with or without Docker, see [game2/server/README.md](game2/server/README.md). If you run a public one, put your own name and services into the [privacy notice](game2/src/app/privacy.ts) first.

## Privacy

No accounts, ads or tracking. Ships and progress stay in your browser. On the demo, photos are only used to read your ship and are deleted within an hour. The full notice is in the game, under *About and privacy*.

## The code

TypeScript with [PixiJS](https://pixijs.com) for the game, Python with FastAPI and OpenCV for the scanner. The scanner runs on an ordinary processor and sends nothing to other services.

| | |
|---|---|
| [`game2/`](game2/README.md) | **The game.** Everything below is only kept to look things up |
| `game/` | The version before it |
| `src/`, `scanner/`, `scripts/`, `tests/` | The very first demo |
| `docs/` | How weapons and effects should look |

Good places to start: [how the code is built](game2/docs/architecture.md), [the rules of the game](game2/docs/design.md) and [how the scanner reads](game2/server/README.md).

```bash
npm run check                                # types and tests of the game, in game2
server/.venv/bin/python server/tests/run.py  # tests of the server and scanner
```

## Bugs and questions

*Report a bug* is on every screen of the game. You can also open an issue here or write to [ben@lrnm.eu](mailto:ben@lrnm.eu).

## Licence and thanks

© 2026 Ben Dedic. [GPL-3.0-only](LICENSE), without any warranty.

Based on [Event Horizon](https://github.com/PavelZinchenko/event-horizon-main) by Pavel Zinchenko, under the same licence: the strength of parts and weapons comes from its data. Code, pictures and sounds here are our own, and the two games are not connected. Lettering: VT323 by Peter Hull.
