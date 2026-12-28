# Drawn ship duel, version 3

Fly ships drawn on squared paper: take a photo, check what was read, fight. Or start with a ready-made ship and change it. The version before is in `../game`.

## New in version 3

- The campaign and quick battles are kept apart. Each has its own hangar, and when you draw a ship you say which it is for.
- Campaign ships are plans until built. Building costs materials (metal, crystal, isotopes, plasma), which you win in fights. All sizes of a weapon need the same kinds.
- Three classes: scout, frigate, cruiser. Larger ones are unlocked by the campaign, in three sectors of eight missions.
- Progress is slower: a new ship takes several fights. Losing costs nothing, and every enemy destroyed in a lost fight still brings some scrap metal.
- New screens in the look of an old ship computer, and ships that look different by type, modifier and side.
- Any size of box works for a part, from its smallest size on. The size and shape decide what it is good at. Weapons turn to the side with an aiming unit, and there are torpedoes.
- A drawn box without a symbol is empty space, so plain hull. Fields for more parts are added in the shipyard.

## Start it

```bash
npm install          # once
npm run build        # after every change to the game
npm run serve        # game and photo scanner; the first run sets up Python
```

It prints an address for this computer, one with a code to scan for others on your network, and one for Tailscale. On Windows with WSL, phones need a firewall rule once: see `server/README.md`, which also covers a home server.

## Put the demo on a server

`server/README.md` says how, with Docker or without. The image has the demo, whose campaign ends with the first sector. `npm run build:demo` makes the same without Docker; `npm run build` always makes the whole game.

Photos of drawings are only kept where `server/local.env` asks for it.

## Give it to a friend without a server

```bash
npm run build:single # after npm run build, which empties the folder
```

`dist/single/index.html` is the whole game in one file that opens in a browser. Everything but reading photos works. Ships are given on as files, because a link needs an address both people can open.

## Work on it

| | |
|---|---|
| `npm run dev` | The game while you change it. Start the server too if you need the scanner |
| `npm run check` | Types and all tests of the game |
| `server/.venv/bin/python server/tests/run.py` | Tests of the scanner, about a minute |
| `npm run scans:report` | What the scanner got wrong, from the scans and corrections the server keeps |
| `npm run balance:classes`, `balance:sizes`, `balance:modifiers`, `balance:campaign` | Balance of the classes, weapon sizes, modifiers and the campaign, flown by the computer |

- `docs/architecture.md`: the layers, and how to add a weapon, part or screen
- `docs/design.md`: what the game is and which rules hold it together
- `docs/differences.md`: where we differ from Event Horizon on purpose
- `docs/look.md`: how things look, and why
