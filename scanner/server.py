"""Serves the scanner to phones on the same network, and the game to fly the ship in.

    python server.py            https for phones, with live camera hints (they warn once about the certificate), and http://localhost for this computer
    python server.py --http     no warning, but the phone's own camera app takes the photo
"""
import argparse
import datetime
import io
import ipaddress
import json
import os
import re
import secrets
import socket
import subprocess
import threading
from collections import OrderedDict

import cv2
import numpy as np
import segno
import uvicorn
from fastapi import Body, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

import scan
from boxes import box_at, covered, notch
from shapes import block_box, cells
from page import S, ScanError

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, '..', 'dist')
SHIPS = os.path.join(HERE, 'scans')
TYPES = {'reactor', 'tank', 'armour', 'armouredTank', 'energyShield', 'reactiveArmour', 'shieldGenerator', 'antimatter', 'reloader', 'amplifier',
         'rangeExtender', 'speedEngine', 'turnEngine', 'titanEngine'}
WEAPONS = {'rocket', 'missile', 'missiles', 'acid', 'pulsar', 'plasmaWeb', 'pulse', 'neutron', 'shotgun', 'laser', 'beam', 'lightning'}
MAX_BYTES = 25_000_000
ID = re.compile(r'[A-Za-z0-9_-]{6,32}')

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
pages = OrderedDict()       # recent scans being checked, newest last
sessions = OrderedDict()    # which ship each desktop's QR code led to
work = threading.Lock()     # one scan at a time keeps a small computer responsive
address = {'base': ''}


@app.exception_handler(ScanError)
def scan_error(_, e): return JSONResponse({'detail': str(e)}, 422)


def good_id(s):
    if not ID.fullmatch(s): raise HTTPException(404, 'Not found')
    return s


def read_photo(photo):
    data = photo.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES: raise HTTPException(413, 'That photo is too large.')
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if data else None
    if img is None: raise ScanError('That file could not be opened as a photo.')
    return img


def keep(key, page, result):
    pages[key] = (page, result)
    pages.move_to_end(key)
    while len(pages) > 20: pages.popitem(last=False)
    h, w = page['ink'].shape
    return {'id': key, 'columns': w // S, 'rows': h // S, 'sureLimit': scan.SURE, 'version': secrets.token_hex(4), 'small': page['step'] < 30, **result}


def find(key):
    if key not in pages: raise HTTPException(404, 'This scan is no longer here. Please take the photo again.')
    return pages[key]


@app.post('/api/scan')
def new_scan(photo: UploadFile = File()):
    img = read_photo(photo)
    with work: page, result = scan.scan_image(img)
    return keep(secrets.token_urlsafe(9), page, result)


@app.post('/api/scan/{key}/closeup')
def closeup(key: str, photo: UploadFile = File()):
    page, result = find(key)
    img = read_photo(photo)
    with work:
        page = scan.add_closeup(page, img)
        result = scan.read_page(page)
    return keep(key, page, result)


@app.post('/api/scan/{key}/turn')
def turn(key: str):
    page, _ = find(key)
    with work:
        page = scan.turned(page, 3)         # a quarter turn clockwise
        result = scan.read_page(page)
    return keep(key, page, result)


@app.get('/api/scan/{key}/page.jpg')
def page_picture(key: str):
    ok, jpg = cv2.imencode('.jpg', find(key)[0]['flat'], [cv2.IMWRITE_JPEG_QUALITY, 88])
    return Response(jpg.tobytes(), media_type='image/jpeg', headers={'Cache-Control': 'no-store'})


def point(page, b):
    return notch(page['ink'], b)[0], covered(page['ink'], b, [b])


@app.post('/api/scan/{key}/box')
def tapped_box(key: str, body: dict = Body()):
    page, _ = find(key)
    h, w = page['ink'].shape
    try:
        x, y = float(body['x']), float(body['y'])
        taken = [block_box({'type': b.get('type'), **{k: int(b[k]) for k in 'xywh'}}) for b in body.get('blocks', [])[:500]]
    except (KeyError, TypeError, ValueError): raise HTTPException(400, 'That tap could not be read.')
    if not (0 <= x < w // S and 0 <= y < h // S): raise HTTPException(400, 'That is outside the page.')
    with work: b = box_at(page['ink'], scan.reader(), x, y, taken)
    kinds = b.pop('guesses')
    return {**b, 'guesses': list(dict.fromkeys(scan.block_type(k, b['w'], b['h']) for k in kinds)), **dict(zip(('notch', 'blocked'), point(page, b)))}


def clean_blocks(raw, columns, rows):
    if not isinstance(raw, list) or not 0 < len(raw) <= 500: raise HTTPException(400, 'A ship needs between 1 and 500 blocks.')
    out, used = [], set()
    for b in raw:
        try:
            t = b['type']; x, y, w, h = (int(b[k]) for k in 'xywh')
        except (KeyError, TypeError, ValueError): raise HTTPException(400, 'A block is incomplete.')
        if t not in TYPES | WEAPONS or not (0 <= x and 0 <= y and 1 <= w <= 12 and 1 <= h <= 12 and x + w <= columns and y + h <= rows):
            raise HTTPException(400, 'A block does not fit on the page.')
        squares = cells(block_box(dict(type=t, x=x, y=y, w=w, h=h)))
        if squares & used: raise HTTPException(400, 'Two blocks overlap.')
        used |= squares
        o = dict(type=t, x=x, y=y, w=w, h=h)
        if t == 'pulsar': o['mark'] = 2
        elif t in WEAPONS and b.get('notch') in (-1, 1):
            o['angle'] = 90 * b['notch']
            if b.get('blocked') is True: o['blocked'] = True
        out.append(o)
    return out


@app.post('/api/scan/{key}/ship')
def save_ship(key: str, body: dict = Body()):
    page, _ = find(key)
    h, w = page['ink'].shape
    blocks = clean_blocks(body.get('blocks'), w // S, h // S)
    hull = scan.find_hull(page['ink'], blocks)
    scan.fan_shotguns(blocks)
    name = ' '.join(str(body.get('name') or '').split())[:30] or 'My ship'
    ship = scan.to_ship(blocks, hull, 'scan-' + secrets.token_urlsafe(9), name)
    os.makedirs(SHIPS, exist_ok=True)
    with open(os.path.join(SHIPS, ship['id'] + '.json'), 'w') as f: json.dump(ship, f, indent=1)
    session = body.get('session')
    if isinstance(session, str) and session in sessions: sessions[session] = ship['id']
    return ship


@app.get('/squared-paper.png')
def squared_paper():
    return FileResponse(os.path.join(HERE, 'canvas.png'), media_type='image/png', filename='squared-paper.png')


@app.get('/api/ships/{ship_id}')
def get_ship(ship_id: str):
    path = os.path.join(SHIPS, good_id(ship_id) + '.json')
    if not os.path.exists(path): raise HTTPException(404, 'No such ship.')
    return FileResponse(path, media_type='application/json')


@app.post('/api/session')
def new_session():
    s = secrets.token_urlsafe(9)
    sessions[s] = None
    while len(sessions) > 200: sessions.popitem(last=False)
    url = f"{address['base']}/phone?s={s}"
    out = io.BytesIO()
    segno.make(url, error='m').save(out, kind='svg', scale=8, border=3, dark='#1f3fa8', light='#fff', xmldecl=False)
    return {'session': s, 'url': url, 'qr': out.getvalue().decode()}


@app.get('/api/session/{s}')
def session_state(s: str):
    if s not in sessions: raise HTTPException(404, 'This code has expired.')
    return {'ship': sessions[s]}


def built(name):
    path = os.path.join(DIST, name)
    if not os.path.exists(path): raise HTTPException(503, 'Run "npm run build" first.')
    return FileResponse(path, media_type='text/html', headers={'Cache-Control': 'no-cache'})


@app.get('/')
@app.get('/phone')
def scanner_page(): return built('scan.html')


@app.get('/game')
def game_page(): return built('index.html')


def own_addresses():
    """This computer's addresses on the local network, home networks first."""
    found = []
    try: found = subprocess.run(['hostname', '-I'], capture_output=True, text=True, timeout=5).stdout.split()
    except OSError: pass
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 9)); found.append(s.getsockname()[0])      # sends nothing; only picks the route
    except OSError: pass
    ips = {a for a in found if ':' not in a and not ipaddress.ip_address(a).is_loopback}
    rank = lambda a: (not a.startswith('192.168.'), not ipaddress.ip_address(a).is_private, a)
    return sorted(ips, key=rank) or ['127.0.0.1']


def certificate(ips):
    """A certificate for this computer only. Browsers warn about it, because nobody else vouches for it."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    folder = os.path.join(HERE, 'certs'); os.makedirs(folder, mode=0o700, exist_ok=True)
    crt, key_path, note = (os.path.join(folder, n) for n in ('cert.pem', 'key.pem', 'for.txt'))
    if os.path.exists(note) and open(note).read() == ' '.join(ips) and os.path.exists(crt) and os.path.exists(key_path):
        until = x509.load_pem_x509_certificate(open(crt, 'rb').read()).not_valid_after_utc
        if until > datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7): return crt, key_path
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Ship scanner')])
    now = datetime.datetime.now(datetime.timezone.utc)
    names = [x509.DNSName('localhost'), x509.IPAddress(ipaddress.ip_address('127.0.0.1')), *[x509.IPAddress(ipaddress.ip_address(i)) for i in ips]]
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=365))
            .add_extension(x509.SubjectAlternativeName(names), False)
            .add_extension(x509.ExtendedKeyUsage([x509.ExtendedKeyUsageOID.SERVER_AUTH]), False).sign(key, hashes.SHA256()))
    with open(os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'wb') as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    with open(crt, 'wb') as f: f.write(cert.public_bytes(serialization.Encoding.PEM))
    with open(note, 'w') as f: f.write(' '.join(ips))
    return crt, key_path


def serve_locally(port, http):
    """The address for this computer itself. On Windows with WSL its network address only works from other devices.
    A second, plain listener that only this computer can reach saves it the certificate warning."""
    if http: return f'http://localhost:{port}'
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try: s.bind(('127.0.0.1', port + 1))
        except OSError: return f'https://localhost:{port}'         # that port is taken, so live with the warning
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=port + 1, log_level='warning'))
    threading.Thread(target=server.run, daemon=True).start()
    return f'http://localhost:{port + 1}'


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--port', type=int, default=8443); a.add_argument('--http', action='store_true')
    a.add_argument('--address', help='the address phones should use, if the guess is wrong')
    o = a.parse_args()
    ips = own_addresses()
    host = o.address or ips[0]
    address['base'] = f"{'http' if o.http else 'https'}://{host}:{o.port}"
    scan.reader()
    here = serve_locally(o.port, o.http)
    print(f"\nOn this computer:  {here}/\nOn your phone:     {address['base']}/phone\n")
    segno.make(address['base'] + '/phone', error='l').terminal(compact=True)
    print('\nThe phone must be on the same Wi-Fi. Press Ctrl+C to stop.\n', flush=True)
    tls = {} if o.http else dict(zip(('ssl_certfile', 'ssl_keyfile'), certificate(ips)))
    uvicorn.run(app, host='0.0.0.0', port=o.port, log_level='warning', **tls)


if __name__ == '__main__':
    main()
