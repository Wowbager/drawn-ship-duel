# The server

Serves the built game, reads photos of drawn ships, and passes a ship from a phone to a computer. Without it the game still works, only drawing doesn't.

Scans are in memory for an hour at most, ships on their way to a computer until it has them, or for half an hour. Addresses of players are never logged. They are in memory for the limits, and forgotten some minutes after the last request.

**Photos are not kept**, unless a computer is told to. The game then promises players to delete them within an hour, and nothing about a scan reaches the disk.

**On a computer that is told to**, photos stay on disk with what was read and what the player made of it, so that mistakes of the scanner can be found. The game says so before a photo is taken. Place and camera data are taken out of the photo first, and nothing says who sent it. Put this into `server/local.env`:

```
SHIPS_KEEP_SCANS=1
SHIPS_KEPT_MB=0
```

`0` keeps them forever; with any other number the oldest go once that much space is used. `local.env` is in neither git nor the Docker image, so copying the game to a server never takes this along. To forget one scan, delete its folder in `data/scans`.

## What the scanner gets wrong

```bash
npm run scans:report                          # in the game folder
npm run scans:report -- --again               # also reads every kept page with the scanner as it is now
```

It compares the first reading with the ship the player made of it: wrong symbols, one box read as two, two as one, wrong sizes, boxes not seen, wrong directions. `data/scans/report.html` shows a picture of each. Those the scanner was sure about come first, because nobody was asked about them. A scan counts once its ship was made. Players sometimes change their mind while correcting, so look at the picture before blaming the scanner.

`--again` is the way to check a scanner that was changed or trained anew: fewer differences than before means it got better on real drawings.

## On your own computer

```bash
npm install        # once, in the game folder
npm run build      # in the game folder, after every change to the game
npm run serve      # the first run sets up Python by itself
```

It prints a plain address for this computer (`http://localhost:8601`), one for others on your network (`https://…:8600`), and one for Tailscale if this computer is on it. The start menu of the game shows the one on your network too. Codes and links use the network you opened the game on. Phones warn about the certificate once, because this computer made it itself. A phone only allows the live camera on https.

**On Windows with WSL**, phones can't connect until Windows lets them in. Run this once in PowerShell as administrator, with your own network's address range; the second range is Tailscale's:

```powershell
New-NetFirewallHyperVRule -Name DrawnShips -DisplayName "Drawn ship duel" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 8600 -RemoteAddresses 192.168.1.0/24,100.64.0.0/10 -Action Allow
```

The old scanner used port 8443, so its rule doesn't cover this one.

## On a home server

Put it behind a proxy that has a real certificate, such as Caddy or nginx. From the game folder:

```bash
docker build -f server/Dockerfile -t drawn-ships .
docker run -d --restart unless-stopped --memory 1500m -p 127.0.0.1:8600:8600 \
  -v drawn-ships-data:/game/server/data \
  -e SHIPS_PUBLIC_URL=https://ships.example.org -e SHIPS_PROXY=172.16.0.0/12 drawn-ships
```

The image has the **demo**: its campaign ends with the first sector, the Rim, and quick battle has every ship. Add `--build-arg GAME=production` to the build for the whole campaign.

Nothing in `drawn-ships-data` needs a backup: ships and progress live in the players' browsers, and scans aren't kept.

Without Docker, with Node and Python on the server:

```bash
npm install && npm run build:demo
SHIPS_PLAIN=1 SHIPS_PUBLIC_URL=https://ships.example.org npm run serve
```

With Caddy, this is the whole configuration:

```
ships.example.org {
	reverse_proxy 127.0.0.1:8600
}
```

The port itself must only be reachable through the proxy: that is why plain http listens on 127.0.0.1 unless `SHIPS_HOST` says otherwise, and why the Docker line above starts with `127.0.0.1:`. Behind a proxy the server can't tell slow or idle connections of one visitor from those of others, so that is up to the proxy; it only drops connections that send no complete request within ten seconds.

Caddy sets no limit on connections for each visitor by itself. On a server that many people know, put something in front that does.

nginx also needs `client_max_body_size 15m;` and `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. It writes large uploads and answers to its own disk unless told otherwise, and photos must not end up there: `proxy_request_buffering off;` and `proxy_max_temp_file_size 0;`. If the proxy keeps logs, they contain the addresses of scans, which work for an hour.

## Settings

`server/run.sh --help` lists them. Each is a flag, an environment variable, or a line in `local.env` for this computer only. Flags win, then the environment.

| Variable | Meaning |
|---|---|
| `SHIPS_PORT` | Port, 8600. Without a proxy, 8601 is used too |
| `SHIPS_HOST` | Address to listen on: everyone on the network, or with plain http only this computer. The Docker image listens to everyone inside its container |
| `SHIPS_PUBLIC_URL` | The address players open. Guessed on a home network |
| `SHIPS_PLAIN` | `1` for plain http, behind a proxy that does the https |
| `SHIPS_PROXY` | Address or network of that proxy, so that limits count players and not the proxy. Not needed when both run on the same computer without Docker |
| `SHIPS_DATA` | Folder for the certificate and the kept scans |
| `SHIPS_KEEP_SCANS` | `1` keeps photos and corrections on disk. Off by default |
| `SHIPS_KEPT_MB` | Disk space for them, 2000. `0` is no limit |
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
| `kept.py`, `report.py` | Kept scans, and what they say about the scanner |
| `scanner/scan.py` | Photo in, blocks out |
| `scanner/ink.py`, `grid.py`, `page.py` | Tells pen from print, follows the printed squares, straightens the page |
| `scanner/boxes.py`, `hull.py` | Finds boxes, outline and notches |
| `scanner/pens.py`, `train.py`, `reader.py` | Made-up drawings, learning from them, reading symbols |

How the squares are found: first at full size. When that shows nothing, or the boxes explain little of the drawing, smaller copies are tried: a small ship that fills the picture has squares too large to follow otherwise. One free square around the ship is enough.

Every page is read twice, with one and with 2 by 2 printed squares as a square of the ship (`_upright` in `scan.py`). Double squares win when they explain at least 0.77 of what single ones do. On 62 pages ordinary ships stayed at 0.70 or less and double ones at 0.83 or more.

After changing a symbol in `pens.py`, train again and run the tests, in this folder:

```bash
.venv/bin/python -m scanner.train     # about ten minutes, up to 12 cores
.venv/bin/python tests/run.py         # about a minute; --full measures everything
```

## How well it reads

Blocks read exactly right (symbol, size, place, direction), and in brackets how many were wrong without the player being asked. "Before" is the scanner of the first demo, which only knew the letters. `tests/run.py --full` measures again.

| Drawings | Before | Now |
|---|---|---|
| Three real photos, old letters | 96 of 104 (1) | 102 of 104 (0) |
| The same, dim, blurred, turned, tilted | 1013 of 1144 (23) | 1092 of 1144 (1) |
| The same, photographed from a screen | 1032 of 1248 (6) | 1086 of 1248 (1) |
| Real stylus drawings, old letters | 292 of 299 (0) | 279 of 286 (0) |
| Made-up drawings on a screen, old letters | 1635 of 1662 (14) | 1727 of 1770 (2) |
| Made-up drawings on a screen, new symbols | 1217 of 1662 | 1744 of 1770 (1) |
| Made-up drawings on paper, old letters | 1088 of 2056 (112) | 2047 of 2056 (0) |
| Made-up drawings on paper, new symbols | 714 of 2056 (223) | 2044 of 2056 (0) |
| The game's own symbols, copied by a shaky made-up hand | 1113 of 2104 (217) | 2002 of 2104 (26) |
| Made-up drawings on paper with torpedoes, shotguns and aiming units | | 2096 of 2128 (12) |

"Before" was measured without the aiming units and torpedoes that some of the made-up drawings have now. On 27 December 2026 the made-up engines got larger, because real ones that nearly filled their box were read as reactors: seven of eight on the first two kept scans, two of them unnoticed. All eight are right now.

On 28 December 2026 a new player's first drawings were read badly. The made-up drawings had no reactors in boxes of one square by two, and hardly any other part in small boxes, so the scanner had never seen what a first ship is made of. Now every symbol is shown in every size the game has, small ones most, with thinner pens and hull lines that start at the corner of a box. On the 15 kept scans of that time, 26 of 208 boxes differ from what the player made of them instead of 41, seven of them without a question, and the player is asked about 34 boxes instead of 47. Three of the seven are weapons the other way round, which the player may simply have turned. Later that day the antimatter reactor went and shotguns of 1 by 3 came, and the scanner was trained and measured again. The stylus drawing had one antimatter reactor, which is painted over for the test. Twelve of the 26 unnoticed mistakes with a shaky hand are rockets taken for torpedoes.

The new weapon symbols, torpedoes, shotguns and aiming units have not been tried on real handwriting yet: there are no photos of them. The kept scans will show it.
