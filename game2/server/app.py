"""The web side: hands out the game, takes photos, and passes ships from a phone to a computer. The API is described in docs/architecture.md."""
import contextlib
import json
import os
import secrets
import threading
from collections import OrderedDict
from typing import Annotated, Literal
from urllib.parse import urlsplit

import segno
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.formparsers import MultiPartParser

import guard
from kept import Kept
from memory import Gone, Memory
from scanner import tasks
from scanner.errors import NOT_A_PHOTO, TOO_LARGE, ScanError
from scanner.shapes import SYMBOLS, as_box, cells
from settings import Settings
from worker import Busy, Failed, Worker

MultiPartParser.spool_max_size = guard.PHOTO + 1      # photos never touch the disk
HOUR = 3600
VERSIONS = 3           # of one page
HELD = 8               # ships on their way to one computer, which asks for one at a time
Whole = Annotated[int, Field(strict=True)]
Photo = Annotated[bytes, File()]


class Changed(Exception):
    """The page has another version than the browser thinks."""


class Waiting(Exception):
    """This caller has a photo here already."""


class Strict(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)


class Block(Strict):
    x: Annotated[Whole, Field(ge=0, le=400)]
    y: Annotated[Whole, Field(ge=0, le=400)]
    w: Annotated[Whole, Field(ge=1, le=12)]
    h: Annotated[Whole, Field(ge=1, le=12)]
    symbol: str | None = None


class Boxes(Strict):
    boxes: Annotated[list[Block], Field(min_length=1, max_length=2)]
    taken: Annotated[list[Block], Field(max_length=500)] = []


class Part(Block):
    side: Literal['left', 'right'] | None = None
    slant: bool = False


Point = Annotated[list[float], Field(min_length=2, max_length=2)]


class Result(Strict):
    blocks: Annotated[list[Part], Field(min_length=1, max_length=500)]
    hull: Annotated[list[Annotated[list[Point], Field(max_length=1000)]], Field(max_length=100)] = []


class Tap(Strict):
    x: float
    y: float
    taken: Annotated[list[Block], Field(max_length=500)] = []


class Blocks(Strict):
    blocks: Annotated[list[Block], Field(min_length=1, max_length=500)]


def create_app(settings: Settings, public_url: str, addresses: dict[str, str] | None = None) -> FastAPI:
    """`addresses` are the ones on each network, from network.addresses."""
    networks = addresses or {}
    hosts = {urlsplit(u).hostname: u for u in networks.values()}

    def home(request: Request):
        """The address to give on. Whoever came over Tailscale gets the Tailscale one, because the local one may not work for them. Only our own addresses count, never just any name a caller sends."""
        return hosts.get(request.url.hostname, public_url)

    room = settings.memory_mb * 1_000_000
    scans, handoffs = Memory(HOUR, 8, room * 2 // 3), Memory(HOUR // 2, 20, room // 3)
    kept = Kept(os.path.join(settings.data, 'scans'), settings.kept_mb, settings.keep_scans)
    changing, readers = threading.Lock(), set()
    # A long scan must not hold up someone else's taps.
    reading, looking = Worker(queue=12, seconds=settings.scan_seconds), Worker(queue=12, seconds=15)

    def close(): reading.close(); looking.close()

    @contextlib.asynccontextmanager
    async def life(_):
        reading.warm_up(); looking.warm_up()
        yield
        close()

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=life)
    app.state.close = close
    app.add_middleware(guard.Guard, scans_per_minute=settings.scans_per_minute)

    say = lambda text, code, after=None: JSONResponse({'detail': text}, code, {'Retry-After': str(after)} if after else None)
    app.add_exception_handler(ScanError, lambda _, e: say(str(e), 422))
    app.add_exception_handler(Gone, lambda _, e: say('This is no longer here. Please start again.', 404))
    app.add_exception_handler(Busy, lambda _, e: say(guard.FULL, 503, 4))
    app.add_exception_handler(Waiting, lambda _, e: say('Your last photo is still being read. Please try again in a moment.', 429, 3))
    app.add_exception_handler(Changed, lambda _, e: say('This page has changed in the meantime. Please take the photo again.', 409))
    app.add_exception_handler(Failed, lambda _, e: say('This photo could not be read. Please take another one.', 500))
    app.add_exception_handler(RequestValidationError, lambda _, e: say('That request could not be understood.', 400))

    def read(request, task, *args):
        """Reads a page for someone, one at a time for each caller, so that nobody can fill the whole queue."""
        who = guard.caller(request.scope)
        with changing:
            if who in readers: raise Waiting
            readers.add(who)
        try: return reading.run(task, *args)
        finally:
            with changing: readers.discard(who)

    def page_of(key, version):
        """The browser says which version of the page it shows, and gets answers about that one."""
        scan = scans.get(key)
        with changing:
            if version not in scan: raise Changed
            scan.move_to_end(version)
            return scan[version]

    def keep(answer, key=None, who='', folder=None, after=None):
        """Adds a version of a page. The ones before stay for a while: the player may have stopped waiting for this one, and go on with what is on the screen."""
        page, result = answer
        version, now = secrets.token_hex(4), {'page': page, 'columns': result['columns'], 'rows': result['rows'], 'folder': folder}
        if after: after.add_task(kept.reading, folder, version, page, result)
        with changing:
            versions = OrderedDict(scans.get(key)) if key else OrderedDict()
            versions[version] = now
            while len(versions) > VERSIONS: versions.popitem(last=False)
            size = sum(len(v) for one in versions.values() for v in one['page'].values() if isinstance(v, bytes))
            if key: scans.replace(key, versions, size)
            else: key = scans.add(versions, size, who)
        return {'id': key, 'version': version, **result}

    def on_page(scan, blocks):
        """The blocks as plain data, if they can really be on this page."""
        used = set()
        for b in blocks:
            if b.symbol is not None and b.symbol not in SYMBOLS or b.x + b.w > scan['columns'] or b.y + b.h > scan['rows']: raise HTTPException(400, 'A block does not fit on the page.')
            squares = cells(as_box(b.model_dump()))
            if squares & used: raise HTTPException(400, 'Two blocks overlap.')
            used |= squares
        return [b.model_dump() for b in blocks]

    @app.get('/api/info')
    def info(request: Request): return {'scanner': True, 'publicUrl': home(request), 'selfSigned': settings.self_signed, 'keeps': settings.keep_scans, 'addresses': networks}

    @app.post('/api/scans')
    def new_scan(request: Request, photo: Photo, after: BackgroundTasks):
        folder = kept.new()
        def photo_too():
            if not folder: return
            try: kept.photo(folder, looking.run(tasks.cleaned, photo))
            except (ScanError, Busy, Failed): pass
        try: answer = read(request, tasks.new_scan, photo)
        except (ScanError, Failed) as e:
            # What can't be read at all says most about the scanner. A file that is no photo says nothing.
            if str(e) not in (NOT_A_PHOTO, TOO_LARGE):
                threading.Thread(target=lambda: (kept.failed(folder, str(e) or 'crashed'), photo_too()), daemon=True).start()
            raise
        after.add_task(photo_too)
        return keep(answer, who=guard.caller(request.scope), folder=folder, after=after)

    @app.post('/api/scans/{key}/closeup')
    def closeup(request: Request, key: str, v: str, photo: Photo, after: BackgroundTasks):
        scan = page_of(key, v)
        return keep(read(request, tasks.closeup, scan['page'], photo), key, folder=scan['folder'], after=after)

    @app.post('/api/scans/{key}/turn')
    def turn(request: Request, key: str, v: str, after: BackgroundTasks):
        scan = page_of(key, v)
        return keep(read(request, tasks.turn, scan['page']), key, folder=scan['folder'], after=after)

    @app.get('/api/scans/{key}/page.jpg')
    def picture(key: str, v: str): return Response(page_of(key, v)['page']['picture'], media_type='image/jpeg')

    @app.post('/api/scans/{key}/box')
    def box(key: str, v: str, tap: Tap):
        scan = page_of(key, v)
        if not (0 <= tap.x < scan['columns'] and 0 <= tap.y < scan['rows']): raise HTTPException(400, 'That is outside the page.')
        return looking.run(tasks.tapped, scan['page'], tap.x, tap.y, on_page(scan, tap.taken))

    @app.post('/api/scans/{key}/boxes')
    def boxes(key: str, v: str, body: Boxes):
        """Reads boxes the player has cut in two or joined."""
        scan = page_of(key, v)
        both = on_page(scan, [*body.boxes, *body.taken])
        return {'boxes': looking.run(tasks.reread, scan['page'], both[:len(body.boxes)], both[len(body.boxes):])}

    @app.put('/api/scans/{key}/result')
    def result(key: str, v: str, body: Result):
        """What the player made of it. Only kept to find the scanner's mistakes."""
        scan = page_of(key, v)
        kept.result(scan['folder'], v, on_page(scan, body.blocks), body.hull)
        return {}

    @app.post('/api/scans/{key}/hull')
    def hull(key: str, v: str, body: Blocks):
        scan = page_of(key, v)
        return {'hull': looking.run(tasks.hull, scan['page'], on_page(scan, body.blocks))}

    @app.post('/api/handoffs')
    def new_handoff(request: Request):
        key = handoffs.add((0, ()), 100, guard.caller(request.scope))
        url = f'{home(request)}/scan.html#{key}'
        return {'id': key, 'url': url, 'qr': segno.make(url, error='m').svg_inline(scale=8, border=3, dark='#000', light='#fff', omitsize=True)}

    @app.put('/api/handoffs/{key}')
    async def deliver(request: Request, key: str):
        handoffs.get(key)
        raw = await request.body()
        try: body = json.loads(raw, parse_constant=lambda _: 1 / 0)
        except (ValueError, RecursionError, ZeroDivisionError): body = None
        if not isinstance(body, dict) or not isinstance(body.get('ship'), dict) or not body.keys() <= {'ship', 'picture', 'other'}: raise HTTPException(400, 'That is not a ship.')
        # Read again only now: another ship may have come while this one was on its way.
        count, held = handoffs.get(key)
        held = (*held, raw)[-HELD:]
        handoffs.replace(key, (count + 1, held), sum(map(len, held)))
        return {'arrived': count + 1}

    @app.get('/api/handoffs/{key}')
    def collect(key: str, seen: int = 0):
        """`seen` is how many ships the computer has already, so that it doesn't get the same one again and again."""
        count, held = handoffs.get(key)
        if count <= seen: return {'ship': None, 'arrived': count}
        # The next one after those, or the oldest that is still here.
        at = max(seen, count - len(held))
        return Response(held[at - count + len(held)], media_type='application/json', headers={'X-Arrived': str(at + 1)})

    @app.api_route('/api/{rest:path}', methods=['GET', 'POST', 'PUT', 'DELETE'])
    def unknown(rest: str): raise HTTPException(404, 'There is nothing here.')

    if os.path.isfile(os.path.join(settings.dist, 'index.html')): app.mount('/', Game(directory=settings.dist, html=True))
    else: app.get('/')(lambda: say('The game has not been built yet. Run "npm run build" first.', 503))
    return app


class Game(StaticFiles):
    """The built game. Files in assets/ have their contents in their name, so browsers may keep them; everything else is asked for again."""

    def file_response(self, full_path, *args, **kw):
        r = super().file_response(full_path, *args, **kw)
        kept = os.path.basename(os.path.dirname(str(full_path))) == 'assets'
        r.headers['Cache-Control'] = 'public, max-age=31536000, immutable' if kept else 'no-cache'
        return r
