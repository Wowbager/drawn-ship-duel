# Drawn ship duel

Space fights between ships drawn on squared paper: take a photo of a drawing, check what was read, and fly it.

| Folder | What |
|---|---|
| **`game2/`** | **The game.** Start with [game2/README.md](game2/README.md) |
| `game/` | The version before it, kept to look things up |
| `src/`, `scanner/`, `scripts/`, `tests/` | The very first demo, with its own scanner |
| `docs/` | How weapons and effects look. Parts of it still count, see [game2/docs/look.md](game2/docs/look.md) |

```bash
cd game2
npm install          # once
npm run build        # after every change
npm run serve        # game and photo scanner
```

Not in git: kept scans and certificates (`game2/server/data`) and the settings of one computer (`game2/server/local.env`).

## Licence

GPL-3.0-only, see [LICENSE](LICENSE). © 2026 Ben Dedic. Parts and weapons follow the data of [Event Horizon](https://github.com/PavelZinchenko/event-horizon-main) by Pavel Zinchenko, which is under the same licence. The two games are not connected.
