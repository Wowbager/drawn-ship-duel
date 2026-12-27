# Drawn ship duel

Fly ships drawn on squared paper: take a photo, check what was read, fight. Or start with a ready-made ship and change it.

## Start it

```bash
npm install          # once
npm run build        # after every change to the game
npm run serve        # game and photo scanner; the first run sets up Python
```

It prints an address for this computer and one, with a code to scan, for phones on the same Wi-Fi. On Windows with WSL, phones need a firewall rule once: see `server/README.md`, which also covers a home server.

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
| `npm run balance` | Win rates of ships and stars, flown by the computer |

- `docs/architecture.md`: the layers, and how to add a weapon, part, star or screen
- `docs/differences.md`: where we differ from Event Horizon on purpose
- `../docs/visual-design.md`: how things look, and why
