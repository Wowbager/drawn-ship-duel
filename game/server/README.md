# The server

Serves the built game, reads photos of drawn ships, and passes a ship from a phone to a computer. Without it the game still works, only drawing doesn't.

Nothing of the players is kept on disk or logged. Scans are in memory for an hour, ships on their way to a computer for half an hour.

## On your own computer

```bash
npm run build      # in the game folder, after every change to the game
npm run serve      # the first run sets up Python by itself
```

It prints two addresses: a plain one for this computer (`http://localhost:8601`), and one for phones on the same Wi-Fi (`https://…:8600`). Phones warn about the certificate once, because this computer made it itself. A phone only allows the live camera on https.

**On Windows with WSL**, phones can't connect until Windows lets them in. Run this once in PowerShell as administrator, with your own network's address range:

```powershell
New-NetFirewallHyperVRule -Name DrawnShips -DisplayName "Drawn ship duel" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 8600 -RemoteAddresses 192.168.1.0/24 -Action Allow
```

The old scanner used port 8443, so its rule doesn't cover this one.

## On a home server

Put it behind a proxy that has a real certificate, such as Caddy or nginx. From the game folder:

```bash
docker build -f server/Dockerfile -t drawn-ships .
docker run -d --restart unless-stopped --memory 1500m -p 127.0.0.1:8600:8600 \
  -e SHIPS_PUBLIC_URL=https://ships.example.org -e SHIPS_PROXY=172.16.0.0/12 drawn-ships
```

With Caddy, this is the whole configuration:

```
ships.example.org {
	reverse_proxy 127.0.0.1:8600
}
```

The port itself must only be reachable through the proxy: that is why plain http listens on 127.0.0.1 unless `SHIPS_HOST` says otherwise, and why the Docker line above starts with `127.0.0.1:`. Behind a proxy the server can't tell slow or idle connections of one visitor from those of others, so that is up to the proxy; it only drops connections that send no complete request within ten seconds.

nginx also needs `client_max_body_size 15m;` and `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. If the proxy keeps logs, they contain the addresses of scans, which work for an hour.

## Settings

`server/run.sh --help` lists them. Each is a flag or an environment variable.

| Variable | Meaning |
|---|---|
| `SHIPS_PORT` | Port, 8600. Without a proxy, 8601 is used too |
| `SHIPS_HOST` | Address to listen on: everyone on the network, or with plain http only this computer. The Docker image listens to everyone inside its container |
| `SHIPS_PUBLIC_URL` | The address players open. Guessed on a home network |
| `SHIPS_PLAIN` | `1` for plain http, behind a proxy that does the https |
| `SHIPS_PROXY` | Address or network of that proxy, so that limits count players and not the proxy. Not needed when both run on the same computer without Docker |
| `SHIPS_DATA` | Folder for the certificate |
| `SHIPS_DIST` | Folder with the built game |
| `SHIPS_SCANS_PER_MINUTE` | Per player, 6, with 12 at once |
| `SHIPS_SCAN_SECONDS` | How long reading one photo may take, 25. Most take under 5; raise it on a very slow computer |
| `SHIPS_MEMORY_MB` | For scans and ships on their way, 300. Uploads and the scanner itself need up to about 900 more |

## Files

| File | What |
|---|---|
| `start.py`, `settings.py`, `network.py` | Starting, settings, certificate |
| `app.py` | The API from `docs/architecture.md` |
| `connection.py`, `guard.py` | Idle connections; how often, how much and how slowly someone may send |
| `memory.py`, `worker.py` | Forgetting, and a separate process for the scanner |
| `scanner/scan.py` | Photo in, blocks out |
| `scanner/ink.py`, `grid.py`, `page.py` | Tells pen from print, follows the printed squares, straightens the page |
| `scanner/boxes.py`, `hull.py` | Finds boxes, outline and notches |
| `scanner/pens.py`, `train.py`, `reader.py` | Made-up drawings, learning from them, reading symbols |

After changing a symbol in `pens.py`, train again and run the tests, in this folder:

```bash
.venv/bin/python -m scanner.train     # about ten minutes, up to 12 cores
.venv/bin/python tests/run.py         # about a minute; --full measures everything
```

## How well it reads

Blocks read exactly right (symbol, size, place, direction), and in brackets how many were wrong without the player being asked. "Before" is the scanner of the first demo, which only knew the letters. `tests/run.py --full` measures again.

| Drawings | Before | Now |
|---|---|---|
| Three real photos, old letters | 96 of 104 (1) | 99 of 104 (0) |
| The same, dim, blurred, turned, tilted | 1013 of 1144 (23) | 1067 of 1144 (1) |
| The same, photographed from a screen | 1032 of 1248 (6) | 1057 of 1248 (1) |
| Real stylus drawings, old letters | 292 of 299 (0) | 292 of 299 (0) |
| Made-up drawings on a screen, old letters | 1635 of 1662 (14) | 1655 of 1662 (0) |
| Made-up drawings on a screen, new symbols | 1217 of 1662 | 1654 of 1662 (1) |
| Made-up drawings on paper, old letters | 1088 of 2056 (112) | 1960 of 2056 (22) |
| Made-up drawings on paper, new symbols | 714 of 2056 (223) | 1975 of 2056 (6) |
| The game's own symbols, copied by a shaky made-up hand | 1113 of 2104 (217) | 1815 of 2104 (68) |

The new weapon symbols have not been tried on real handwriting yet: there are no photos of them.
